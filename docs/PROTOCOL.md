# Godox trigger Bluetooth protocol

How Godox Bluetooth triggers (X2T, XPro II, X3 Pro) are driven over Bluetooth Low Energy,
documented for interoperability. "The app" below means the official Godox Flash app, whose
behaviour Amnar reproduces.

Implemented twice, in `packages/core/src/protocol` (TypeScript) and `crates/amnar-protocol`
(Rust); both are checked against `packages/core/fixtures/protocol-vectors.json`.

Status: tested on 2026-12-21 with a `GDBH` trigger and an AD600 Pro II. Login (factory password),
manual power, TTL, off, standby, the modeling lamp (proportional and fixed 25 % / 100 %), test
fire and beep all work.

Two findings from that test:

- Beep is controlled only by the trigger-wide `A0` byte; the per-group `A1` beep byte has no
  effect.
- **Communication is one-way, app → trigger.** The trigger reports nothing back: changes made on
  the trigger raise no notification, the readable characteristics (`FEC7`, `FFF1`) only hold the
  last value written to them, and the `F0 E0` status never arrived. The only replies are the login
  answer (`PWOK`) on FFF4. The app cannot read the trigger's state; it is the source of truth and
  pushes its settings to the trigger.

## Discovery

- Triggers advertise a local name `<TYPE>-<id>`, e.g. `GDBA-1A2B`. The app keeps names that
  contain `-` and start with `GD` or `Ami`.
- Known types: `GDBA` (supports OTA), `GDBH`, `GDB5`, `Ami`.

## GATT

| Service                                | Characteristic | Use                                                                                    |
| -------------------------------------- | -------------- | -------------------------------------------------------------------------------------- |
| `FEC0`                                 | `FEC7`         | Binary packets (A0 / A1). Write **with** response, one packet per ack.                 |
| `FEC0`                                 | `FEC8`         | Status notifications (`F0 E0 ...`). Indications on most types, notifications on `Ami`. |
| `FFF0`                                 | `FFF1`         | ASCII commands (login, test fire, clock). Write **without** response.                  |
| `FFF0`                                 | `FFF4`         | ASCII replies (`PWOK,...`). Notify.                                                    |
| `F000FFC0-0451-4000-B000-000000000000` | `FFC1`, `FFC2` | TI OAD firmware update. Not used here.                                                 |

The app subscribes FFF4, then FEC8, with ~500 ms between steps.

## Login

After connecting, write to FFF1:

```
<token>,Psub,<password>
token = 1000000 - (rand(1..=98) * 10000 + unix_seconds % 10000)
```

The factory password is `000000`. The trigger answers on FFF4 with `PWOK,<code>`; the app
also checks that `<code>` decodes to the current time ±20 s, which we skip. Any other reply
means a wrong password. Change password: `1111,Pset,<new>`.

After login the app sends `<ms>,Sync` to set the trigger clock.

## Text commands (FFF1)

`<ms>` is milliseconds since 2017-01-01 00:00 local time.

| Frame               | Effect                         |
| ------------------- | ------------------------------ |
| `<ms>,Test`         | Test fire every enabled group. |
| `<ms>,Sync`         | Set the trigger clock.         |
| `<ms>,Time`         | Ask for the trigger time.      |
| `<ms+delay+x>,Take` | Delayed fire (unused here).    |

## Binary packets (FEC7)

Every packet ends with a **CRC-8/MAXIM** (Dallas 1-Wire: poly 0x31 reflected, init 0) over all
preceding bytes.

### A1: one group

```
F0 A1 07 GG MM PP LL BB LM TT CC
```

| Byte | Meaning                                                                                                                                                     |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GG` | Group. `00`-`09` = groups 0-9, `0A`-`0F` = A-F.                                                                                                             |
| `MM` | Mode: `00` TTL, `01` Manual, `02` Multi, `03` Off (`--`).                                                                                                   |
| `PP` | Manual power in tenths of a stop below full: `00` = 1/1, `1E` (30) = 1/8, `50` (80) = 1/256, `5A` (90) = 1/512. `FF` in standby. The app sends `32` in TTL. |
| `LL` | Modeling lamp level: `00` for proportional, 25 / 100 for fixed levels.                                                                                      |
| `BB` | Beep: `00` / `01`. Ignored on the tested hardware; the `A0` beep byte decides.                                                                              |
| `LM` | Modeling lamp mode: `00` off, `01` proportional (PROP), `02` fixed (FREE).                                                                                  |
| `TT` | TTL compensation in tenths of a stop, sign-magnitude: `07` = +0.7, `87` = -0.7. `00` in manual.                                                             |

The trigger LCD shows `PP` as `1/2^ceil(PP/10)` plus `(10 - PP % 10) % 10` tenths, e.g. `1B` (27)
= `1/8+0.3`. The 10-stop scale used by the app's alternate display is `10 - PP/10`.

### A0: trigger-wide

```
F0 A0 0A CH BB LP ST MU TI HZ MP SB SC CC
```

| Byte       | Meaning                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------- |
| `CH`       | Channel; the app always sends `FF` (leave unchanged).                                         |
| `BB`       | Beep for every flash on the channel (the only beep switch that works on the tested hardware). |
| `LP`       | Master modeling lamp.                                                                         |
| `ST`       | Relative step for all groups: `01`/`81` ±0.1, `03`/`83` ±0.3, `0A`/`8A` ±1. `00` for none.    |
| `MU`       | `01` while the Multi page is open.                                                            |
| `TI`, `HZ` | Multi: flash count and frequency (default 10 / 10).                                           |
| `MP`       | Multi power, same encoding as `PP` (default 50).                                              |
| `SB`       | Standby: `01` puts all flashes to sleep.                                                      |
| `SC`       | Step counter for `ST`.                                                                        |

The app sends A0 first, then A1 for every group, each waiting for the previous write's ack.

### Status (FEC8 → app)

`F0 E0 xx RR xx xx`: `RR = 01` means flashes have recycled. The app
acknowledges by writing `F0 E0` to FEC7.
