//! Wire protocol spoken by Godox Bluetooth flash triggers (X2T, XPro II, X3 Pro).
//!
//! `docs/PROTOCOL.md` is the reference. Everything here is pure: it builds and parses bytes, the transport lives in
//! `amnar-ble`.

use std::fmt;
use std::str::FromStr;

/// One of the 16 radio groups a trigger addresses. A-F are `0x0A..=0x0F`, 0-9 are `0x00..=0x09`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Group(u8);

impl Group {
    pub const A: Group = Group(0x0A);
    pub const B: Group = Group(0x0B);
    pub const C: Group = Group(0x0C);
    pub const D: Group = Group(0x0D);
    pub const E: Group = Group(0x0E);
    pub const F: Group = Group(0x0F);

    /// Letters first, then digits, the way the triggers list them.
    pub fn all() -> impl Iterator<Item = Group> {
        (0x0A..=0x0F).chain(0x00..=0x09).map(Group)
    }

    /// Byte used on the wire.
    pub fn wire(self) -> u8 {
        self.0
    }

    pub fn from_wire(byte: u8) -> Option<Group> {
        (byte <= 0x0F).then_some(Group(byte))
    }
}

impl fmt::Display for Group {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.0 >= 0x0A {
            write!(f, "{}", (b'A' + self.0 - 0x0A) as char)
        } else {
            write!(f, "{}", self.0)
        }
    }
}

impl FromStr for Group {
    type Err = ParseError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_ascii_uppercase().as_bytes() {
            [c @ b'A'..=b'F'] => Ok(Group(0x0A + c - b'A')),
            [c @ b'0'..=b'9'] => Ok(Group(c - b'0')),
            _ => Err(ParseError::Group(s.to_owned())),
        }
    }
}

/// Manual output in tenths of a stop below full power: 0 = 1/1, 30 = 1/8, 80 = 1/256.
/// This is the exact byte the trigger expects.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Power(u8);

impl Power {
    pub const FULL: Power = Power(0);
    /// 1/512, the floor of the Godox range (QT/P-series heads).
    pub const MIN: Power = Power(90);

    /// Clamps into `FULL..=MIN`.
    pub fn from_tenths_below_full(tenths: i32) -> Power {
        Power(tenths.clamp(0, 90) as u8)
    }

    /// Godox fraction notation: `1/denominator` plus `plus_tenths` of a stop.
    /// `denominator` is rounded to the nearest power of two.
    pub fn from_fraction(denominator: u32, plus_tenths: u8) -> Power {
        let stops = (denominator.max(1) as f64).log2().round() as i32;
        Power::from_tenths_below_full(stops * 10 - i32::from(plus_tenths))
    }

    /// Profoto-style scale where 10.0 is full power and every 1.0 is one stop.
    pub fn from_stop_scale(value: f64) -> Power {
        Power::from_tenths_below_full(((10.0 - value) * 10.0).round() as i32)
    }

    pub fn tenths_below_full(self) -> u8 {
        self.0
    }

    /// Denominator of the whole stop at or below this power (1, 2, 4 ... 512).
    pub fn denominator(self) -> u32 {
        1 << self.0.div_ceil(10)
    }

    /// Tenths of a stop above `1/denominator` (0-9).
    pub fn plus_tenths(self) -> u8 {
        (10 - self.0 % 10) % 10
    }

    /// Value on the 10-stop scale, e.g. 7.3.
    pub fn stop_scale(self) -> f64 {
        10.0 - f64::from(self.0) / 10.0
    }

    /// Moves by `tenths` of a stop (positive = brighter), staying within `FULL..=floor`.
    pub fn step(self, tenths: i32, floor: Power) -> Power {
        let next = i32::from(self.0) - tenths;
        Power::from_tenths_below_full(next.min(i32::from(floor.0)))
    }

    /// Godox step pattern used by the trigger's dial: 0.0 -> 0.3 -> 0.7 -> 1.0 within a stop.
    pub fn step_third(self, up: bool, floor: Power) -> Power {
        let frac = self.plus_tenths();
        let delta = match (up, frac) {
            (true, 3) | (false, 7) => 4,
            _ => 3,
        };
        self.step(if up { delta } else { -delta }, floor)
    }
}

impl PartialOrd for Power {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Power {
    /// Brighter is greater.
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        other.0.cmp(&self.0)
    }
}

impl fmt::Display for Power {
    /// Fraction notation matching the trigger LCD: `1/8`, `1/8+0.3`.
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self.plus_tenths() {
            0 => write!(f, "1/{}", self.denominator()),
            p => write!(f, "1/{}+0.{p}", self.denominator()),
        }
    }
}

impl FromStr for Power {
    type Err = ParseError;

    /// Accepts `1/8`, `1/8+0.3` or a stop-scale value such as `7.3`.
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let err = || ParseError::Power(s.to_owned());
        let s = s.trim();
        if let Some(rest) = s.strip_prefix("1/") {
            let (den, plus) = rest.split_once('+').unwrap_or((rest, "0"));
            let den: u32 = den.parse().map_err(|_| err())?;
            if !den.is_power_of_two() || den > 512 {
                return Err(err());
            }
            let plus: f64 = plus.parse().map_err(|_| err())?;
            if !(0.0..1.0).contains(&plus) {
                return Err(err());
            }
            Ok(Power::from_fraction(den, (plus * 10.0).round() as u8))
        } else {
            let value: f64 = s.parse().map_err(|_| err())?;
            if !(1.0..=10.0).contains(&value) {
                return Err(err());
            }
            Ok(Power::from_stop_scale(value))
        }
    }
}

/// TTL flash exposure compensation in tenths of a stop, -3.0 to +3.0.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub struct TtlComp(i8);

impl TtlComp {
    pub fn from_tenths(tenths: i32) -> TtlComp {
        TtlComp(tenths.clamp(-30, 30) as i8)
    }

    pub fn tenths(self) -> i8 {
        self.0
    }

    /// Sign-magnitude byte: bit 7 set for negative values.
    fn wire(self) -> u8 {
        if self.0 >= 0 {
            self.0 as u8
        } else {
            0x80 | self.0.unsigned_abs()
        }
    }
}

impl fmt::Display for TtlComp {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let v = f64::from(self.0) / 10.0;
        if self.0 > 0 {
            write!(f, "+{v:.1}")
        } else {
            write!(f, "{v:.1}")
        }
    }
}

impl FromStr for TtlComp {
    type Err = ParseError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let value: f64 = s
            .trim()
            .parse()
            .map_err(|_| ParseError::Ttl(s.to_owned()))?;
        if !(-3.0..=3.0).contains(&value) {
            return Err(ParseError::Ttl(s.to_owned()));
        }
        Ok(TtlComp::from_tenths((value * 10.0).round() as i32))
    }
}

/// What a group fires as. Multi (stroboscopic) mode is not exposed yet.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Mode {
    Manual(Power),
    Ttl(TtlComp),
    /// Shown as `--` on the trigger: the group does not fire.
    Off,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub enum ModelingLamp {
    #[default]
    Off,
    /// Lamp brightness follows flash power.
    Proportional,
    /// Fixed brightness, 0-100 % (25 and 100 confirmed on hardware).
    Fixed(u8),
}

/// Everything the trigger stores for one group.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct GroupSettings {
    pub mode: Mode,
    pub modeling_lamp: ModelingLamp,
    pub beep: bool,
}

impl Default for GroupSettings {
    fn default() -> Self {
        GroupSettings {
            mode: Mode::Manual(Power::from_fraction(8, 0)),
            modeling_lamp: ModelingLamp::Off,
            beep: false,
        }
    }
}

/// Trigger-wide switches carried by the `A0` packet.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub struct TriggerSettings {
    pub beep: bool,
    /// Master modeling-lamp switch; each group still picks its own lamp mode.
    pub modeling_lamp: bool,
    /// Puts every flash on the channel to sleep.
    pub standby: bool,
}

/// Per-group settings, written to FEC7:
/// `F0 A1 07 group mode power lamp_level beep lamp_mode ttl crc`.
pub fn group_packet(group: Group, s: &GroupSettings) -> [u8; 11] {
    // The app sends 0x32 as power for TTL and keeps the last manual power for Off.
    let (mode, power, ttl) = match s.mode {
        Mode::Manual(p) => (0x01, p.tenths_below_full(), 0x00),
        Mode::Ttl(c) => (0x00, 0x32, c.wire()),
        Mode::Off => (0x03, 0x32, 0x00),
    };
    let (lamp_mode, lamp_level) = match s.modeling_lamp {
        ModelingLamp::Off => (0x00, 0x00),
        ModelingLamp::Proportional => (0x01, 0x00),
        ModelingLamp::Fixed(pct) => (0x02, pct.min(100)),
    };
    seal([
        0xF0,
        0xA1,
        0x07,
        group.wire(),
        mode,
        power,
        lamp_level,
        s.beep.into(),
        lamp_mode,
        ttl,
    ])
}

/// Trigger-wide settings, written to FEC7 before group packets:
/// `F0 A0 0A channel beep lamp step multi times hz multi_power standby step_count crc`.
/// Channel 0xFF leaves the trigger's channel alone; the multi fields carry the app's defaults.
pub fn trigger_packet(s: &TriggerSettings) -> [u8; 14] {
    seal([
        0xF0,
        0xA0,
        0x0A,
        0xFF,
        s.beep.into(),
        s.modeling_lamp.into(),
        0x00,
        0x00,
        10,
        10,
        50,
        s.standby.into(),
        0x00,
    ])
}

/// Written to FEC7 after every `F0 E0` status notification.
pub const STATUS_ACK: [u8; 2] = [0xF0, 0xE0];

/// Login frame for FFF1. The trigger answers `PWOK,<code>` on FFF4 when the password matches.
/// `nonce` is 1..=98 in the app; `unix_seconds` is the current time.
pub fn password_frame(password: &str, unix_seconds: u64, nonce: u8) -> Vec<u8> {
    let token = 1_000_000 - (u64::from(nonce) * 10_000 + unix_seconds % 10_000);
    format!("{token},Psub,{password}").into_bytes()
}

/// Text commands on FFF1 carry milliseconds since 2017-01-01 00:00 local time.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TextCommand {
    /// Fires every enabled group once.
    TestFire,
    /// Sets the trigger clock; the app sends it right after login.
    SyncTime,
}

pub fn text_frame(command: TextCommand, millis_since_2017_local: i64) -> Vec<u8> {
    let verb = match command {
        TextCommand::TestFire => "Test",
        TextCommand::SyncTime => "Sync",
    };
    format!("{millis_since_2017_local},{verb}").into_bytes()
}

/// Notification on FEC8: `F0 E0 xx ready xx xx`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Status {
    /// The flashes have recycled and are ready to fire.
    pub ready: bool,
}

pub fn parse_status(bytes: &[u8]) -> Option<Status> {
    match bytes {
        [0xF0, 0xE0, _, ready, _, _] => Some(Status { ready: *ready == 1 }),
        _ => None,
    }
}

/// True for advertised names of Godox triggers, e.g. `GDBA-1A2B`. Same filter as the app.
pub fn is_trigger_name(name: &str) -> bool {
    name.contains('-') && (name.starts_with("GD") || name.starts_with("Ami"))
}

/// Dallas/Maxim CRC-8 (poly 0x31 reflected, init 0) closing every binary packet.
pub fn crc8(bytes: &[u8]) -> u8 {
    bytes.iter().fold(0u8, |mut crc, &b| {
        crc ^= b;
        for _ in 0..8 {
            crc = if crc & 1 != 0 {
                (crc >> 1) ^ 0x8C
            } else {
                crc >> 1
            };
        }
        crc
    })
}

fn seal<const N: usize, const M: usize>(body: [u8; N]) -> [u8; M] {
    debug_assert_eq!(M, N + 1);
    let mut out = [0u8; M];
    out[..N].copy_from_slice(&body);
    out[N] = crc8(&body);
    out
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParseError {
    Group(String),
    Power(String),
    Ttl(String),
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ParseError::Group(s) => write!(f, "invalid group `{s}` (expected A-F or 0-9)"),
            ParseError::Power(s) => write!(f, "invalid power `{s}` (expected 1/8, 1/8+0.3 or 7.3)"),
            ParseError::Ttl(s) => {
                write!(f, "invalid TTL compensation `{s}` (expected -3.0 to +3.0)")
            }
        }
    }
}

impl std::error::Error for ParseError {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crc_matches_app_lookup_table() {
        // First entries of the Dallas/Maxim CRC-8 lookup table.
        assert_eq!(crc8(&[1]), 94);
        assert_eq!(crc8(&[2]), 188);
        assert_eq!(crc8(&[255]), 53);
    }

    #[test]
    fn group_packet_manual() {
        let s = GroupSettings {
            mode: Mode::Manual("1/8+0.3".parse().unwrap()),
            ..Default::default()
        };
        let p = group_packet(Group::A, &s);
        assert_eq!(&p[..10], &[0xF0, 0xA1, 0x07, 0x0A, 0x01, 27, 0, 0, 0, 0]);
        assert_eq!(p[10], crc8(&p[..10]));
    }

    #[test]
    fn group_packet_ttl_negative_and_off() {
        let ttl = GroupSettings {
            mode: Mode::Ttl("-0.7".parse().unwrap()),
            ..Default::default()
        };
        assert_eq!(
            &group_packet(Group::B, &ttl)[3..10],
            &[0x0B, 0x00, 0x32, 0, 0, 0, 0x87]
        );
        let off = GroupSettings {
            mode: Mode::Off,
            beep: true,
            modeling_lamp: ModelingLamp::Proportional,
        };
        assert_eq!(
            &group_packet("3".parse().unwrap(), &off)[3..10],
            &[0x03, 0x03, 0x32, 0, 1, 1, 0]
        );
    }

    #[test]
    fn power_round_trips_through_notations() {
        for tenths in 0..=90 {
            let p = Power::from_tenths_below_full(tenths);
            assert_eq!(p.to_string().parse::<Power>().unwrap(), p, "{p}");
            assert_eq!(Power::from_stop_scale(p.stop_scale()), p);
        }
        assert_eq!("1/1".parse::<Power>().unwrap(), Power::FULL);
        assert_eq!(Power::from_tenths_below_full(1).to_string(), "1/2+0.9");
        assert_eq!("2.0".parse::<Power>().unwrap().to_string(), "1/256");
        assert!("1/3".parse::<Power>().is_err());
    }

    #[test]
    fn third_steps_follow_trigger_dial() {
        let floor = Power::from_fraction(256, 0);
        let mut p = Power::from_fraction(8, 0);
        let seen: Vec<_> = (0..3)
            .map(|_| {
                p = p.step_third(true, floor);
                p.to_string()
            })
            .collect();
        assert_eq!(seen, ["1/8+0.3", "1/8+0.7", "1/4"]);
        assert_eq!(Power::FULL.step(10, floor), Power::FULL);
        assert_eq!(floor.step(-10, floor), floor);
    }

    #[test]
    fn text_frames() {
        assert_eq!(
            password_frame("000000", 1_700_000_123, 5),
            b"949877,Psub,000000"
        );
        assert_eq!(text_frame(TextCommand::TestFire, 42), b"42,Test");
    }

    #[test]
    fn status_and_names() {
        assert_eq!(
            parse_status(&[0xF0, 0xE0, 0, 1, 0, 0]),
            Some(Status { ready: true })
        );
        assert_eq!(parse_status(&[0xF0, 0xA1]), None);
        assert!(is_trigger_name("GDBA-1A2B"));
        assert!(!is_trigger_name("GDBA"));
    }
}
