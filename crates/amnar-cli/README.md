# amnar-cli

`amnar`, the command-line tool for Godox flashes over a Bluetooth trigger.

```sh
cargo run -p amnar-cli -- scan                 # --all lists every Bluetooth device
cargo run -p amnar-cli -- set A=1/8+0.3 B=6.3 C=ttl:-0.7 D=off --fire
cargo run -p amnar-cli -- fire
cargo run -p amnar-cli -- standby              # --wake to undo
cargo run -p amnar-cli -- monitor              # print everything the trigger sends
```

Options: `--device <name>`, `--password <pin>` (default `000000`), `--lamp off|prop|<pct>`,
`--beep` (one switch for all flashes). On macOS the binary embeds an `Info.plist` with the
Bluetooth usage description.
