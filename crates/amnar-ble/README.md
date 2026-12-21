# amnar-ble

Bluetooth access to Godox triggers on [btleplug](https://github.com/deviceplug/btleplug)
(CoreBluetooth on macOS, WinRT on Windows, BlueZ on Linux).

- `scan`, `scan_named`: find triggers (names `GD…-xxxx`, `Ami-…`), strongest first.
- `Link`: raw GATT link (write bytes, notifications, read and subscribe to everything). The desktop
  app uses only this; its TypeScript core builds the packets.
- `Trigger`: logged-in trigger with typed commands, for the CLI.

Not published to crates.io.
