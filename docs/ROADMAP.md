# Roadmap

## Now

- [x] Hardware, 2026-12-21 (`GDBH` trigger): login, manual power, TTL, off, standby, modeling
      lamp (PROP, 25 %, 100 %), test fire and beep work.
      Beep follows only the trigger-wide switch; the `F0 E0` status never arrives.
- [x] `amnar monitor`: the trigger does not report changes made on it (no notifications, readable
      characteristics only echo the last write), so the app stays the source of truth.
- [x] Mobile UI mocks (phone portrait): list with power lines, details and TOATE as bottom sheets.
- [x] `apps/mobile` on Expo SDK 58 + react-native-ble-plx, sharing `@amnar/core` and `@amnar/react`.
- [ ] Mobile on a real phone: development build through EAS (`eas build --profile development`),
      Bluetooth permissions, sheet gestures, haptics.

- [x] Publish `@amnar/core`, `@amnar/web` and `@amnar/react-native` 0.1.0 to npm (staged, with provenance).

## Later

- [ ] Multi (stroboscopic) mode: A0 multi fields, group mode `02`.
- [ ] Mobile: long-press a row letter to link groups (the sheet's Link button covers it for now).
- [ ] Mobile: app icon and splash for Android adaptive icons (template images still in place).
- [ ] Windows and Linux builds of the desktop app.
