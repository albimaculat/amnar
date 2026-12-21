# Amnar

Control Godox X-system flashes from your computer or phone, through the Bluetooth trigger you
already own.

Amnar talks to a Godox X2T, XPro II or X3 Pro trigger over Bluetooth and sets power, mode,
modeling lamp and beep for every group it reaches: AD600, AD600 Pro II, AD200, V1 and the rest of
the X system. It replaces the official Godox Flash app with something faster to use on set.

> **Status:** early, but working. Tested with a Godox `GDBH` trigger and an AD600 Pro II: power,
> TTL, off, standby, modeling lamp, beep and test fire all work. Communication is one-way (app →
> trigger): changes made on the trigger itself are not seen by the app, which is the source of
> truth. See [docs/PROTOCOL.md](docs/PROTOCOL.md) and
> [docs/ROADMAP.md](docs/ROADMAP.md).

Not affiliated with or endorsed by Godox. "Godox" is a trademark of its owner.

## What it does

- **Power per group** in Godox notation (`1/8 +0.3`) or on a 10-stop scale (`7.3`), in 0.1 steps,
  TTL compensation (±3.0) or off.
- **All groups at once**, keeping their ratio: the move stops when any head reaches full power or
  its minimum.
- **Linked groups** (for example two background lights) that move together.
- **Your studio**: pick the heads you own; each group shows its model, its real minimum power and
  the energy in Ws.
- **Modeling lamp** (off, proportional, 25 %, 100 %), **beep**, **standby** and **test fire**.
- **Names** for groups (Key, Fill, Rim), a configurable number of visible channels, English and
  Romanian.

## Apps

| App                      | Platforms             | Highlights                                                                                     |
| ------------------------ | --------------------- | ---------------------------------------------------------------------------------------------- |
| Desktop (`apps/desktop`) | macOS, Windows, Linux | One fader per group, a large focus panel, full keyboard control. Tauri 2, ~11 MB.              |
| Mobile (`apps/mobile`)   | iOS, Android          | A list with a power line per group; details and "all groups" in bottom sheets. Swipe, haptics. |
| CLI (`crates/amnar-cli`) | macOS, Windows, Linux | Scripting and quick checks from a terminal.                                                    |

## Quick start

Requirements: Node 26, pnpm 12, Rust 1.92+. Mobile also needs Xcode or Android Studio for a
development build.

```sh
pnpm install
pnpm dev                              # desktop app
pnpm --filter @amnar/mobile ios       # mobile, iOS simulator (Bluetooth needs a real phone)
```

Before connecting, turn Bluetooth on in the trigger's menu and disconnect it from any phone: a
trigger that is already connected does not show up. The factory Bluetooth password is `000000`.

### CLI

```sh
cargo run -p amnar-cli -- scan
cargo run -p amnar-cli -- set A=1/8+0.3 B=6.3 C=ttl:-0.7 D=off --fire
cargo run -p amnar-cli -- fire
cargo run -p amnar-cli -- standby          # --wake to undo
cargo run -p amnar-cli -- monitor          # print everything the trigger sends, until Ctrl-C
```

Power takes the Godox fraction (`1/1` to `1/512`, optional `+0.1` to `+0.9`) or the 10-stop scale
(`10.0` is full power, `2.0` is 1/256). Options: `--device <name>`, `--password <pin>`,
`--lamp off|prop|<pct>`, `--beep`. `scan --all` lists every Bluetooth device in range.

### Desktop keyboard

| Keys             | Action                                  |
| ---------------- | --------------------------------------- |
| `A`-`F`, `0`-`9` | select a group (`←` `→` neighbour)      |
| `↑` `↓`          | ±0.3 stop (`⇧` 0.1, `⌥` 1)              |
| `⌘↑` `⌘↓`        | all groups, keeping the ratio           |
| `M` `T` `O`      | manual, TTL, off                        |
| `L` / `S`        | modeling lamp / beep                    |
| `Enter`          | type a value (`1/8+0.3`, `7.3`, `-0.7`) |
| `N` / `K`        | name the group / link to the right      |
| `Space`          | test fire                               |
| `?`              | show the keyboard legend                |

## How it is built

A pnpm + Turborepo monorepo for TypeScript and a Cargo workspace for Rust. All behaviour lives in
shared packages; each app supplies a Bluetooth transport and its own UI.

```
apps/desktop ─┐   @amnar/react   ┌─ Tauri ─ amnar-ble ─ btleplug (CoreBluetooth, WinRT, BlueZ)
              ├── @amnar/core ───┤
apps/mobile ──┘                  └─ react-native-ble-plx

crates/amnar-cli ─ amnar-ble ─ amnar-protocol
```

Every package and crate has its own README:

| Path                                             | What                                                                                   |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| [`apps/desktop`](apps/desktop)                   | Desktop app (Tauri 2 + React).                                                         |
| [`apps/mobile`](apps/mobile)                     | Phone app (Expo).                                                                      |
| [`packages/core`](packages/core)                 | `@amnar/core` (npm): power notation, session logic, the trigger protocol, login, sync. |
| [`packages/web`](packages/web)                   | `@amnar/web` (npm): Web Bluetooth transport for Chrome and Edge.                       |
| [`packages/react-native`](packages/react-native) | `@amnar/react-native` (npm): react-native-ble-plx transport; the mobile app uses it.   |
| [`packages/react`](packages/react)               | Hooks both apps share: `useSession`, `useTrigger`.                                     |
| [`packages/i18n`](packages/i18n)                 | English and Romanian strings with typed keys.                                          |
| [`packages/tokens`](packages/tokens)             | Design tokens for Tailwind (desktop) and Uniwind (mobile).                             |
| [`crates/amnar-protocol`](crates/amnar-protocol) | The protocol in Rust, for the CLI.                                                     |
| [`crates/amnar-ble`](crates/amnar-ble)           | Bluetooth link and logged-in trigger on btleplug.                                      |
| [`crates/amnar-cli`](crates/amnar-cli)           | The `amnar` command-line tool.                                                         |

Documentation in [`docs/`](docs): [protocol](docs/PROTOCOL.md),
[stack and decisions](docs/STACK.md), [releasing the npm packages](docs/RELEASING.md),
[roadmap](docs/ROADMAP.md).

The protocol is implemented twice (TypeScript for the apps, Rust for the CLI). Both are checked
against the same golden vectors in `packages/core/fixtures/protocol-vectors.json`, so they cannot
drift apart.

## Packages on npm

Want to control Godox flashes from your own JavaScript? Three packages are published under the
`@amnar` scope:

| Package                                                                                                          | What                                                                              |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`@amnar/core`](packages/core#readme) ([npm](https://www.npmjs.com/package/@amnar/core))                         | Protocol, power notation, session logic, login and sync. No Bluetooth of its own. |
| [`@amnar/web`](packages/web#readme) ([npm](https://www.npmjs.com/package/@amnar/web))                            | Web Bluetooth transport (Chrome, Edge).                                           |
| [`@amnar/react-native`](packages/react-native#readme) ([npm](https://www.npmjs.com/package/@amnar/react-native)) | React Native transport on react-native-ble-plx (iOS, Android).                    |

```sh
npm install @amnar/core @amnar/web
```

Each package README has installation, an example and the API. They are released together: the
[publish workflow](.github/workflows/publish.yml) stages them on a version tag, with npm
provenance, and a maintainer approves them with 2FA; see
[docs/RELEASING.md](docs/RELEASING.md). Locally, `pnpm build:packages` builds them (ESM and type
declarations, with tsdown).

## Development

```sh
pnpm test          # TypeScript tests
pnpm typecheck
pnpm rust:test     # Rust tests, including the shared protocol vectors
pnpm rust:lint
pnpm build         # desktop bundle for the current OS
pnpm format
```

Dependencies are pinned, and pnpm refuses packages published less than a day ago.

## License

[MIT](LICENSE). The protocol notes in [docs/PROTOCOL.md](docs/PROTOCOL.md) describe how the trigger
is driven, for interoperability; this repository contains no code or assets from Godox.
