# @amnar/core

Control Godox X-system flashes through a Bluetooth trigger (X2T, XPro II, X3 Pro) from
JavaScript: browser, React Native, Node or Tauri.

`@amnar/core` speaks the trigger's protocol and keeps the session (power per group, ratios,
links). It does not touch the radio: pair it with a transport.

| Transport                                                                           | Platform                     |
| ----------------------------------------------------------------------------------- | ---------------------------- |
| [`@amnar/web`](https://www.npmjs.com/package/@amnar/web)                            | Chrome, Edge (Web Bluetooth) |
| [`@amnar/react-native`](https://www.npmjs.com/package/@amnar/react-native)          | iOS, Android (ble-plx)       |
| your own: implement `BleTransport` (scan, open, write bytes, forward notifications) | anywhere                     |

Tested with a Godox `GDBH` trigger and an AD600 Pro II. Not affiliated with Godox.

## Install

```sh
npm install @amnar/core @amnar/web
```

## Use

```ts
import { DeviceSync, initialSession, reduce, TriggerClient } from '@amnar/core';
import { webBluetoothTransport } from '@amnar/web';

// From a click: the browser shows its device chooser.
const [found] = await webBluetoothTransport.scan(0);
const client = await TriggerClient.login(await webBluetoothTransport.open(found.name), '000000');

// Keep a session and let DeviceSync send only what changed, latest state first.
let session = initialSession();
const sync = new DeviceSync(client, console.error);
session = reduce(session, { type: 'setPower', id: 'A', power: 30 }); // 1/8
session = reduce(session, { type: 'shiftAll', tenths: 10 }); // every group +1 stop, ratios kept
await sync.update(session);

await client.testFire();
```

Lower level, the packet builders are exported too: `groupPacket`, `triggerPacket`,
`passwordFrame`, `textFrame`, `crc8`, `GATT` (service and characteristic UUIDs).

## API

| Area               | Exports                                                                                                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection         | `TriggerClient.login(link, password)`, then `sendTrigger`, `sendGroups`, `testFire`, `onStatus`, `onDisconnected`, `close`                                                                                  |
| Sync               | `DeviceSync`: `update(session)` sends only changed groups, latest state first; one instance per connection                                                                                                  |
| Transport contract | `BleTransport` (`scan`, `open`), `BleLink` (`writeControl`, `writeText`, `onNotification`, `onDisconnected`, `close`)                                                                                       |
| Errors             | `WrongPasswordError`, `TransportError` with `code`: `bluetoothOff`, `bluetoothTimeout`, `noPermission`, `triggerGone`, `unsupported`                                                                        |
| Session            | `initialSession`, `reduce(session, action)`, `parseSession(unknown)`, `SessionSchema`, `visibleGroups`, `brightest`, `linkOf`                                                                               |
| Actions            | `setPower`, `setTtl`, `nudge`, `stepThird`, `shiftAll`, `setBrightest`, `setMode`, `setLamp`, `cycleLamp`, `rename`, `setModel`, `toggleLink`, `toggleOwned`, `setMaster`, `setVisibleCount`, `setLanguage` |
| Power              | `power`, `ttl`, `fraction`, `stopScale`, `formatTtl`, `parsePower`, `parseTtl`, `stepThird`, `wattSeconds`                                                                                                  |
| Heads              | `CATALOG`, `CATEGORIES`, `findModel`, `floorOf` (minimum power per Godox head)                                                                                                                              |
| Display helpers    | `bigValue`, `levelOf`, `actionForLevel`, `energy`, `belowFloor`, `iconState`, `linkBadge`                                                                                                                   |
| Protocol           | `groupPacket`, `triggerPacket`, `passwordFrame`, `textFrame`, `parseStatus`, `crc8`, `GATT`, `isTriggerName`, `STATUS_ACK`                                                                                  |

Everything is typed; session data parsed from storage goes through Zod (`parseSession`).

## Write a transport

A transport only moves bytes. `open(name)` returns a `BleLink` that writes to the trigger's
`control` characteristic with response and to `text` without response, and forwards notifications
from `status` and `textReply` (UUIDs in `GATT`). See
[`@amnar/web`](https://github.com/albimaculat/amnar/blob/main/packages/web/src/index.ts) for a
complete example in about 100 lines.

## Good to know

- **One-way.** The trigger never reports its state or changes made on it. Your session is the
  source of truth; push it after connecting.
- **Power** is stored in tenths of a stop below full (`0` = 1/1, `30` = 1/8, `80` = 1/256).
  `fraction()`, `stopScale()` and `parsePower()` convert to and from `1/8 +0.3` and `7.3`.
- **Beep** is one switch for all flashes (`master.beep`); the hardware ignores per-group beep.

Protocol notes: [docs/PROTOCOL.md](https://github.com/albimaculat/amnar/blob/main/docs/PROTOCOL.md).
MIT licensed.
