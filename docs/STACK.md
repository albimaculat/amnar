# Stack

## Shape

```
apps/desktop ──┐  @amnar/react    ┌── Tauri commands ── amnar-ble::Link ── btleplug
               ├── @amnar/core ──┤
apps/mobile ───┘                 └── react-native-ble-plx

crates/amnar-cli ── amnar-ble::Trigger ── amnar-protocol
```

- **`@amnar/core` owns all behaviour**: power notation, the session reducer (ratio-preserving
  moves, links, studio inventory), the protocol, the login handshake (`TriggerClient`) and
  `DeviceSync`, which sends only changed groups, latest state first. Apps provide a
  `BleTransport` and render.
- **`@amnar/react` holds the React glue both apps share**: `useSession` (core reducer, storage
  injected: localStorage on desktop, expo-sqlite kv-store on mobile) and `useTrigger` (scan,
  login, one `DeviceSync` per connection). View-model helpers (`bigValue`, `levelOf`, `energy`...)
  live in `@amnar/core/view`.
- **`@amnar/i18n` holds every UI string**, English (default) and Romanian, on i18next +
  react-i18next. `ro.ts` is typed against `en.ts`, so a missing key fails the build. The language
  lives in the session (`setLanguage`); core and transport errors carry codes
  (`WrongPasswordError`, `TransportError`) that `@amnar/react` translates.
- **Platform transports are dumb**: scan, open, write bytes to FEC7 / FFF1, forward FEC8 / FFF4
  notifications. The desktop's Rust side knows nothing about packets.
- **Protocol exists twice** (TS for the apps, Rust for the CLI), held together by
  `packages/core/fixtures/protocol-vectors.json`, generated from Rust and checked by both test
  suites.
- **Core stays platform-neutral**: no DOM or Node typings (`src/globals.d.ts` lists the only host
  globals), no `structuredClone` (Hermes), storage injected by the app.

## Decisions

- Desktop stays on **Tauri 2**: native webview, Rust Bluetooth, ~11 MB bundle. React Native
  desktop has no usable Bluetooth library and no Linux; Tauri mobile is weak on Android Bluetooth.
- Mobile uses **Expo SDK 58** (new architecture, expo-router) with react-native-ble-plx, sharing
  `@amnar/core`, `@amnar/react` and `@amnar/tokens`, with its own UI (list + native form sheets;
  the desktop layout does not fit a phone). Styling through Uniwind (Tailwind 4) on the same
  tokens; gestures with react-native-gesture-handler, haptics with expo-haptics.
- Mobile stays on TypeScript 6 (the version Expo SDK 58 pins); the rest of the repo uses 7.
- UI components are not shared between desktop (DOM, pointer + keyboard) and mobile (native,
  touch); logic, tokens and types are.
- **Communication with the trigger is one-way** (app → trigger), confirmed on hardware: the trigger
  never reports its state or changes made on it. The session in the app is the source of truth and
  is pushed to the trigger on connect and on every change; there is no read-back or two-way sync.
- Names, head models, links and the studio inventory are app-side only: the trigger stores just
  mode, power, lamp and beep per group.

## Published packages

`@amnar/core`, `@amnar/web` (Web Bluetooth) and `@amnar/react-native` (ble-plx) are public on
npm, one shared version, built with tsdown into one ESM file plus bundled declarations. Inside the
monorepo their `exports` point at the TypeScript sources; `publishConfig` swaps in `dist/` on
pack. `.github/workflows/publish.yml` stages them on a `vX.Y.Z` tag with npm provenance (a maintainer
approves with 2FA)
([RELEASING](RELEASING.md)). Everything else is private.

## Versions

Node 26, pnpm 12 (`minimumReleaseAge: 1440`), Turborepo 2, TypeScript 7, React 19, Vite 8,
Tailwind 4, Zod 4, Vitest 5, Tauri 2.13, Rust 1.92+ (edition 2024), btleplug 0.13, Expo SDK 58
(React Native 0.88), react-native-ble-plx 3.5, Uniwind 1.14.
