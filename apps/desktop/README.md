# Amnar desktop

The desktop app (macOS, Windows, Linux): one fader per group, a large focus panel for the selected
group, full keyboard control. Tauri 2 with a React UI.

```sh
pnpm dev                 # from the repo root: tauri dev
pnpm build               # bundle for the current OS (Amnar.app, .msi, .deb / AppImage)
```

- `src/`: React UI on `@amnar/core`, `@amnar/react`, `@amnar/i18n` and `@amnar/tokens`.
- `src/bridge/tauriLink.ts`: the Bluetooth transport, calling the Tauri commands.
- `src-tauri/`: the Rust side, only a transport (`amnar-ble`): scan, open, write bytes, forward
  notifications. It knows nothing about packets.

Keyboard: `A-F`/`0-9` select, `↑↓` ±0.3 (`⇧` 0.1, `⌥` 1), `⌘↑↓` all groups, `M T O` mode, `L`
lamp, `S` beep, `Enter` type a value, `N` name, `K` link, `Space` test, `?` help.
