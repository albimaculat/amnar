//! Golden protocol vectors shared with the TypeScript core (`packages/core/fixtures`).
//! Both implementations must produce these bytes. Regenerate after an intentional change with
//! `AMNAR_WRITE_VECTORS=1 cargo test -p amnar-protocol --test vectors`, then run the TS tests.

use amnar_protocol::*;
use serde_json::{Value, json};

const PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../packages/core/fixtures/protocol-vectors.json"
);

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn mode_json(m: Mode) -> Value {
    match m {
        Mode::Manual(p) => json!({ "kind": "manual", "tenthsBelowFull": p.tenths_below_full() }),
        Mode::Ttl(t) => json!({ "kind": "ttl", "tenths": t.tenths() }),
        Mode::Off => json!({ "kind": "off" }),
    }
}

fn lamp_json(l: ModelingLamp) -> Value {
    match l {
        ModelingLamp::Off => json!({ "kind": "off" }),
        ModelingLamp::Proportional => json!({ "kind": "prop" }),
        ModelingLamp::Fixed(p) => json!({ "kind": "fixed", "percent": p }),
    }
}

fn generate() -> Value {
    let p = |s: &str| s.parse::<Power>().unwrap();
    let t = |s: &str| s.parse::<TtlComp>().unwrap();
    let groups: Vec<(&str, Mode, ModelingLamp, bool)> = vec![
        ("A", Mode::Manual(p("1/8+0.3")), ModelingLamp::Off, false),
        (
            "B",
            Mode::Manual(Power::FULL),
            ModelingLamp::Proportional,
            true,
        ),
        (
            "F",
            Mode::Manual(p("1/256")),
            ModelingLamp::Fixed(25),
            false,
        ),
        (
            "0",
            Mode::Manual(Power::MIN),
            ModelingLamp::Fixed(100),
            true,
        ),
        ("C", Mode::Ttl(t("-0.7")), ModelingLamp::Off, false),
        ("D", Mode::Ttl(t("+3.0")), ModelingLamp::Proportional, false),
        ("9", Mode::Off, ModelingLamp::Off, true),
    ];
    let triggers = [
        TriggerSettings::default(),
        TriggerSettings {
            beep: true,
            modeling_lamp: true,
            standby: false,
        },
        TriggerSettings {
            beep: false,
            modeling_lamp: false,
            standby: true,
        },
    ];
    let group: Vec<Value> = groups
        .iter()
        .map(|(g, mode, lamp, beep)| {
            let settings = GroupSettings {
                mode: *mode,
                modeling_lamp: *lamp,
                beep: *beep,
            };
            json!({
                "group": g, "mode": mode_json(*mode), "lamp": lamp_json(*lamp), "beep": beep,
                "hex": hex(&group_packet(g.parse().unwrap(), &settings)),
            })
        })
        .collect();
    let trigger: Vec<Value> = triggers
        .iter()
        .map(|s| json!({ "beep": s.beep, "modelingLamp": s.modeling_lamp, "standby": s.standby, "hex": hex(&trigger_packet(s)) }))
        .collect();
    let password: Vec<Value> = [
        ("000000", 1_700_000_123u64, 5u8),
        ("123456", 1_766_000_999, 98),
    ]
    .iter()
    .map(|(pw, secs, nonce)| {
        let text = String::from_utf8(password_frame(pw, *secs, *nonce)).unwrap();
        json!({ "password": pw, "unixSeconds": secs, "nonce": nonce, "text": text })
    })
    .collect();
    let text: Vec<Value> = [("test", TextCommand::TestFire, 42i64), ("sync", TextCommand::SyncTime, 315_532_800_123)]
        .iter()
        .map(|(name, cmd, ms)| json!({ "command": name, "millis": ms, "text": String::from_utf8(text_frame(*cmd, *ms)).unwrap() }))
        .collect();
    let status: Vec<Value> = [
        vec![0xF0, 0xE0, 0x00, 0x01, 0x00, 0x00],
        vec![0xF0, 0xE0, 0x00, 0x00, 0x00, 0x00],
        vec![0xF0, 0xA1, 0x07],
    ]
    .iter()
    .map(|b| json!({ "hex": hex(b), "ready": parse_status(b).map(|s| s.ready) }))
    .collect();
    let crc: Vec<Value> = [
        vec![0x01],
        vec![0xFF],
        vec![0xF0, 0xD1, 0x03, 0x02, 0x32, 0x2A],
    ]
    .iter()
    .map(|b| json!({ "hex": hex(b), "crc": crc8(b) }))
    .collect();
    json!({ "group": group, "trigger": trigger, "password": password, "text": text, "status": status, "crc": crc })
}

#[test]
fn vectors_match_shared_fixture() {
    let expected = generate();
    if std::env::var_os("AMNAR_WRITE_VECTORS").is_some() {
        std::fs::write(
            PATH,
            serde_json::to_string_pretty(&expected).unwrap() + "\n",
        )
        .unwrap();
        return;
    }
    let on_disk: Value =
        serde_json::from_str(&std::fs::read_to_string(PATH).expect("fixture missing")).unwrap();
    assert_eq!(
        on_disk, expected,
        "protocol drifted from packages/core/fixtures/protocol-vectors.json"
    );
}
