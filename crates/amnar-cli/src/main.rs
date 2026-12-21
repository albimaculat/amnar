//! `amnar`: command-line control for Godox X-system flashes through a Bluetooth trigger.

mod monitor;

use std::str::FromStr;
use std::time::Duration;

use amnar_ble::{Found, Trigger};
use amnar_protocol::{Group, GroupSettings, Mode, ModelingLamp, Power, TriggerSettings, TtlComp};
use anyhow::{Context, bail};
use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(
    version,
    about = "Control Godox flashes through an X2T / XPro II / X3 Pro trigger over Bluetooth"
)]
struct Cli {
    /// Connect to the trigger whose name contains this text (default: strongest signal).
    #[arg(long, short, global = true)]
    device: Option<String>,
    /// Trigger Bluetooth password.
    #[arg(long, short, global = true, default_value = "000000")]
    password: String,
    /// Seconds to scan before connecting.
    #[arg(long, global = true, default_value_t = 4)]
    scan_secs: u64,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// List nearby triggers.
    Scan {
        /// List every named Bluetooth device, not only Godox triggers.
        #[arg(long)]
        all: bool,
    },
    /// Set groups, e.g. `amnar set A=1/8+0.3 B=6.3 C=ttl:-0.7 D=off`.
    ///
    /// Values: a fraction (1/1 .. 1/512, optional +0.1..+0.9), the 10-stop scale (10.0 = full,
    /// 2.0 = 1/256), `ttl` / `ttl:<comp>` or `off`.
    Set {
        #[arg(required = true, value_name = "GROUP=VALUE")]
        groups: Vec<GroupSpec>,
        /// Modeling lamp for these groups: off, prop or a fixed percentage.
        #[arg(long, default_value = "off")]
        lamp: LampArg,
        /// Beep on every flash after it recycles. The trigger has one switch for all flashes;
        /// the per-group beep byte is ignored by the hardware.
        #[arg(long)]
        beep: bool,
        /// Test fire after applying.
        #[arg(long)]
        fire: bool,
    },
    /// Fire every enabled group once.
    Fire,
    /// Put every flash to sleep, or wake them with --wake.
    Standby {
        #[arg(long)]
        wake: bool,
    },
    /// Print everything the trigger sends (and every readable value that changes) until Ctrl-C.
    /// Use it while turning the trigger's dial to see whether it reports changes.
    Monitor {
        /// Milliseconds between reads of readable characteristics.
        #[arg(long, default_value_t = 1000)]
        poll_ms: u64,
    },
}

#[derive(Clone, Debug)]
struct GroupSpec {
    group: Group,
    mode: Mode,
}

impl FromStr for GroupSpec {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let (group, value) = s
            .split_once('=')
            .ok_or_else(|| format!("`{s}`: expected GROUP=VALUE"))?;
        let group = group.parse::<Group>().map_err(|e| e.to_string())?;
        let value = value.trim().to_ascii_lowercase();
        let mode = match value.as_str() {
            "off" | "--" => Mode::Off,
            "ttl" => Mode::Ttl(TtlComp::default()),
            v if v.starts_with("ttl:") => Mode::Ttl(
                v[4..]
                    .parse()
                    .map_err(|e: amnar_protocol::ParseError| e.to_string())?,
            ),
            v => Mode::Manual(v.parse::<Power>().map_err(|e| e.to_string())?),
        };
        Ok(GroupSpec { group, mode })
    }
}

#[derive(Clone, Copy, Debug)]
struct LampArg(ModelingLamp);

impl FromStr for LampArg {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Ok(LampArg(
            match s.to_ascii_lowercase().trim_end_matches('%') {
                "off" => ModelingLamp::Off,
                "prop" => ModelingLamp::Proportional,
                pct => ModelingLamp::Fixed(
                    pct.parse::<u8>()
                        .ok()
                        .filter(|p| *p <= 100)
                        .ok_or("expected off, prop or 0-100")?,
                ),
            },
        ))
    }
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();
    let scan = Duration::from_secs(cli.scan_secs);

    match cli.command {
        Command::Scan { all } => {
            let found = if all {
                amnar_ble::scan_named(scan, |_| true).await?
            } else {
                amnar_ble::scan(scan).await?
            };
            if found.is_empty() {
                bail!("no Godox trigger found; is Bluetooth enabled on the trigger?");
            }
            for f in found {
                println!(
                    "{:<20} {}",
                    f.name,
                    f.rssi.map_or("?".into(), |r| format!("{r} dBm"))
                );
            }
        }
        Command::Set {
            groups,
            lamp,
            beep,
            fire,
        } => {
            let trigger = connect(scan, cli.device.as_deref(), &cli.password).await?;
            trigger
                .send_trigger(&TriggerSettings {
                    modeling_lamp: lamp.0 != ModelingLamp::Off,
                    beep,
                    standby: false,
                })
                .await?;
            for spec in &groups {
                let settings = GroupSettings {
                    mode: spec.mode,
                    modeling_lamp: lamp.0,
                    beep,
                };
                trigger.send_group(spec.group, &settings).await?;
                println!("{}  {}", spec.group, describe(spec.mode));
            }
            if fire {
                tokio::time::sleep(Duration::from_millis(300)).await;
                trigger.test_fire().await?;
                settle().await;
            }
            trigger.disconnect().await?;
        }
        Command::Fire => {
            let trigger = connect(scan, cli.device.as_deref(), &cli.password).await?;
            trigger.test_fire().await?;
            settle().await;
            trigger.disconnect().await?;
        }
        Command::Monitor { poll_ms } => {
            let trigger = connect(scan, cli.device.as_deref(), &cli.password).await?;
            monitor::run(trigger, Duration::from_millis(poll_ms.max(100))).await?;
        }
        Command::Standby { wake } => {
            let trigger = connect(scan, cli.device.as_deref(), &cli.password).await?;
            trigger
                .send_trigger(&TriggerSettings {
                    standby: !wake,
                    ..Default::default()
                })
                .await?;
            trigger.disconnect().await?;
        }
    }
    Ok(())
}

async fn connect(scan: Duration, device: Option<&str>, password: &str) -> anyhow::Result<Trigger> {
    let found = amnar_ble::scan(scan).await?;
    let target: &Found = match device {
        Some(d) => found
            .iter()
            .find(|f| f.name.to_lowercase().contains(&d.to_lowercase())),
        None => found.first(),
    }
    .context("no matching Godox trigger found; is Bluetooth enabled on the trigger?")?;
    let trigger = Trigger::connect(target, password)
        .await
        .with_context(|| format!("connecting to {}", target.name))?;
    eprintln!(
        "connected to {}{}",
        trigger.name(),
        if trigger.authenticated() {
            ""
        } else {
            " (no login reply)"
        }
    );
    Ok(trigger)
}

fn describe(mode: Mode) -> String {
    match mode {
        Mode::Manual(p) => format!("M {p}  ({:.1})", p.stop_scale()),
        Mode::Ttl(c) => format!("TTL {c}"),
        Mode::Off => "--".into(),
    }
}

/// Text commands go out without a write response; give the radio time to send them before the
/// CLI disconnects, or the last frame can be dropped.
async fn settle() {
    tokio::time::sleep(Duration::from_millis(600)).await;
}
