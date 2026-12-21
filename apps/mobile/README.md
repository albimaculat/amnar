# Amnar mobile

The phone app (iOS, Android): a list of groups with a power line each; group details and "all
groups" open as bottom sheets. Expo SDK 58 with expo-router, styled with Uniwind.

```sh
pnpm --filter @amnar/mobile ios       # native build + iOS simulator (no Bluetooth in the simulator)
pnpm --filter @amnar/mobile dev       # Metro for an installed development build
```

Bluetooth uses [`@amnar/react-native`](../../packages/react-native) (react-native-ble-plx), so the
app needs a development build, not Expo Go. On a real phone: `eas build --profile development`.

- `src/app/`: screens (`index`, `group/[id]`, `all`, `studio`, `connect`, `model/[id]`).
- `src/state/AmnarProvider.tsx`: session, connection and preferences for every screen.
- `src/components/`: rows, the lens-ring dial, gestures and controls.
