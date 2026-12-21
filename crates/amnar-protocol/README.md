# amnar-protocol

The Godox trigger Bluetooth protocol in Rust, for the `amnar` CLI. Pure: builds and parses bytes,
no I/O.

- `group_packet`, `trigger_packet`: the binary `A1` / `A0` packets with their CRC-8.
- `password_frame`, `text_frame`: login, test fire and clock frames.
- `Power`, `TtlComp`, `Group`, `Mode`, `ModelingLamp`: typed values with parsing (`"1/8+0.3"`,
  `"7.3"`, `"-0.7"`).

`tests/vectors.rs` checks it against `packages/core/fixtures/protocol-vectors.json`, the same
golden vectors the TypeScript implementation (`@amnar/core`) is tested on. Regenerate after an
intentional change with `AMNAR_WRITE_VECTORS=1 cargo test -p amnar-protocol --test vectors`.

Protocol reference: [docs/PROTOCOL.md](../../docs/PROTOCOL.md). Not published to crates.io.
