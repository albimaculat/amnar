//! `amnar monitor`: prints everything the trigger sends, to find out whether it reports changes
//! made on the trigger itself (power dial, mode, groups). Nothing in the known protocol does, so
//! this subscribes to every notifying characteristic and polls every readable one.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use amnar_ble::{Channel, LinkEvent, Trigger};
use amnar_protocol as proto;
use btleplug::api::{CharPropFlags, Characteristic};
use uuid::Uuid;

/// Runs until Ctrl-C or until the trigger disconnects.
pub async fn run(trigger: Trigger, poll: Duration) -> anyhow::Result<()> {
    let link = trigger.link();
    let start = Instant::now();
    let stamp = || format!("{:>8.3}s", start.elapsed().as_secs_f64());

    println!("GATT table of {}:", link.name());
    let chars = link.characteristics();
    for c in &chars {
        println!(
            "  service {}  char {}  {}",
            short(c.service_uuid),
            short(c.uuid),
            props(c.properties)
        );
    }

    let subscribed = link.subscribe_all().await?;
    println!("subscribed to {subscribed} notifying characteristic(s)");

    let readable: Vec<&Characteristic> = chars
        .iter()
        .filter(|c| c.properties.contains(CharPropFlags::READ))
        .collect();
    let mut last: BTreeMap<Uuid, Vec<u8>> = BTreeMap::new();
    for c in &readable {
        match link.read(c).await {
            Ok(v) => {
                println!("{}  read   {}  {}", stamp(), short(c.uuid), dump(&v));
                last.insert(c.uuid, v);
            }
            Err(e) => println!("{}  read   {}  error: {e}", stamp(), short(c.uuid)),
        }
    }

    println!("\nlistening; change power, mode or groups on the trigger now. Ctrl-C to stop.\n");
    let mut events = link.events();
    let mut ticker = tokio::time::interval(poll);
    let (mut polls, mut read_errors) = (0u64, 0u64);
    // Self-check: re-send the clock sync a few seconds in. FFF1 then reads back a new value, so a
    // `<- changed` line proves the polling works even if the trigger itself stays silent.
    let self_check = tokio::time::sleep(Duration::from_secs(3));
    tokio::pin!(self_check);
    let mut checked = false;
    loop {
        tokio::select! {
            _ = tokio::signal::ctrl_c() => break,
            event = events.recv() => match event {
                Ok(LinkEvent::Notification { channel, bytes }) => {
                    let name = match channel { Channel::Status => "FEC8", Channel::Text => "FFF4" };
                    let decoded = match proto::parse_status(&bytes) {
                        Some(s) => format!("  (status: ready={})", s.ready),
                        None => String::new(),
                    };
                    println!("{}  notify {name}  {}{decoded}", stamp(), dump(&bytes));
                }
                Ok(LinkEvent::Other { uuid, bytes }) => {
                    println!("{}  notify {}  {}  <- outside the known protocol", stamp(), short(uuid), dump(&bytes));
                }
                Ok(LinkEvent::Disconnected) | Err(_) => {
                    println!("{}  disconnected", stamp());
                    return Ok(());
                }
            },
            _ = &mut self_check, if !checked => {
                checked = true;
                println!("{}  self-check: re-sending clock sync, expect FFF1 to change", stamp());
                trigger.sync_time().await?;
            }
            _ = ticker.tick() => {
                polls += 1;
                for c in &readable {
                    match link.read(c).await {
                        Ok(v) if last.get(&c.uuid) != Some(&v) => {
                            println!("{}  read   {}  {}  <- changed", stamp(), short(c.uuid), dump(&v));
                            last.insert(c.uuid, v);
                        }
                        Ok(_) => {}
                        Err(e) => {
                            read_errors += 1;
                            println!("{}  read   {}  error: {e}", stamp(), short(c.uuid));
                        }
                    }
                }
                // Heartbeat, so silence means "nothing changed", not "stuck".
                if polls % 10 == 0 {
                    println!("{}  alive: {polls} polls of {} values, {read_errors} read errors", stamp(), readable.len());
                }
            }
        }
    }
    trigger.disconnect().await?;
    Ok(())
}

/// `FEC8` for Bluetooth base UUIDs, the full UUID otherwise.
fn short(uuid: Uuid) -> String {
    let s = uuid.to_string();
    if s.starts_with("0000") && s.ends_with("-0000-1000-8000-00805f9b34fb") {
        s[4..8].to_uppercase()
    } else {
        s
    }
}

fn props(p: CharPropFlags) -> String {
    let names = [
        (CharPropFlags::READ, "read"),
        (CharPropFlags::WRITE, "write"),
        (CharPropFlags::WRITE_WITHOUT_RESPONSE, "write-no-resp"),
        (CharPropFlags::NOTIFY, "notify"),
        (CharPropFlags::INDICATE, "indicate"),
    ];
    names
        .iter()
        .filter(|(f, _)| p.contains(*f))
        .map(|(_, n)| *n)
        .collect::<Vec<_>>()
        .join(",")
}

/// Hex bytes plus their printable ASCII, e.g. `50 57 4f 4b  |PWOK|`.
fn dump(bytes: &[u8]) -> String {
    let hex: Vec<String> = bytes.iter().map(|b| format!("{b:02x}")).collect();
    let ascii: String = bytes
        .iter()
        .map(|&b| {
            if (0x20..0x7f).contains(&b) {
                b as char
            } else {
                '.'
            }
        })
        .collect();
    format!("{}  |{ascii}|", hex.join(" "))
}
