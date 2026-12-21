//! Cross-platform Bluetooth link to Godox X-system triggers.
//!
//! Uses btleplug, so the same code runs on macOS (CoreBluetooth), Windows (WinRT) and Linux (BlueZ).
//! Two layers:
//! - [`Link`]: raw transport (connect, write bytes, notifications). The desktop app uses only
//!   this; its TypeScript core builds packets and runs the login itself.
//! - [`Trigger`]: login and typed commands on top of a link, for the CLI.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use amnar_protocol as proto;
use btleplug::api::{
    Central, CharPropFlags, Characteristic, Manager as _, Peripheral as _, ScanFilter, WriteType,
};
use btleplug::platform::{Adapter, Manager, Peripheral};
use futures::StreamExt;
use tokio::sync::{Mutex, broadcast};
use uuid::Uuid;

/// Binary packets (A0/A1), written with response.
const CONTROL: Uuid = bt_uuid(0xFEC7);
/// `F0 E0` status notifications.
const STATUS: Uuid = bt_uuid(0xFEC8);
/// ASCII commands (login, test fire, clock), written without response.
const TEXT: Uuid = bt_uuid(0xFFF1);
/// ASCII replies (`PWOK,...`).
const TEXT_REPLY: Uuid = bt_uuid(0xFFF4);

const fn bt_uuid(short: u16) -> Uuid {
    Uuid::from_u128(((short as u128) << 96) | 0x0000_0000_0000_1000_8000_0080_5f9b_34fb)
}

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("no Bluetooth adapter found")]
    NoAdapter,
    #[error("trigger is missing characteristic {0}")]
    MissingCharacteristic(Uuid),
    #[error("trigger rejected the Bluetooth password")]
    WrongPassword,
    #[error(transparent)]
    Bluetooth(#[from] btleplug::Error),
}

pub type Result<T> = std::result::Result<T, Error>;

/// A trigger seen while scanning.
#[derive(Debug, Clone)]
pub struct Found {
    pub name: String,
    pub rssi: Option<i16>,
    peripheral: Peripheral,
}

/// Which notifying characteristic a frame came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Channel {
    /// FEC8: binary status (`F0 E0 ...`).
    Status,
    /// FFF4: ASCII replies (`PWOK,...`).
    Text,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LinkEvent {
    Notification {
        channel: Channel,
        bytes: Vec<u8>,
    },
    /// A notification from a characteristic outside the known protocol (only after
    /// [`Link::subscribe_all`]); used by the CLI's `monitor` to look for undocumented frames.
    Other {
        uuid: Uuid,
        bytes: Vec<u8>,
    },
    Disconnected,
}

/// Scans the first Bluetooth adapter for `duration` and returns Godox triggers, strongest first.
pub async fn scan(duration: Duration) -> Result<Vec<Found>> {
    scan_named(duration, proto::is_trigger_name).await
}

/// Like [`scan`] but keeps every named device accepted by `keep`. Useful for diagnosing name filters.
pub async fn scan_named(duration: Duration, keep: impl Fn(&str) -> bool) -> Result<Vec<Found>> {
    let adapter = adapter().await?;
    adapter.start_scan(ScanFilter::default()).await?;
    tokio::time::sleep(duration).await;
    adapter.stop_scan().await?;

    let mut found = Vec::new();
    for peripheral in adapter.peripherals().await? {
        let Some(props) = peripheral.properties().await? else {
            continue;
        };
        let Some(name) = props.local_name.filter(|n| keep(n)) else {
            continue;
        };
        found.push(Found {
            name,
            rssi: props.rssi,
            peripheral,
        });
    }
    found.sort_by_key(|f| std::cmp::Reverse(f.rssi.unwrap_or(i16::MIN)));
    Ok(found)
}

async fn adapter() -> Result<Adapter> {
    let manager = Manager::new().await?;
    manager
        .adapters()
        .await?
        .into_iter()
        .next()
        .ok_or(Error::NoAdapter)
}

/// Raw GATT link to one trigger: no protocol knowledge beyond which characteristic is which.
pub struct Link {
    name: String,
    peripheral: Peripheral,
    control: Characteristic,
    text: Characteristic,
    /// The trigger handles one packet per write response; this keeps concurrent callers in line.
    write_lock: Mutex<()>,
    events: broadcast::Sender<LinkEvent>,
}

impl Link {
    /// Connects and subscribes to both notifying characteristics.
    pub async fn open(found: &Found) -> Result<Link> {
        let peripheral = found.peripheral.clone();
        if !peripheral.is_connected().await? {
            peripheral.connect().await?;
        }
        peripheral.discover_services().await?;

        let chars = peripheral.characteristics();
        let find = |uuid: Uuid| {
            chars
                .iter()
                .find(|c| c.uuid == uuid)
                .cloned()
                .ok_or(Error::MissingCharacteristic(uuid))
        };
        let control = find(CONTROL)?;
        let text = find(TEXT)?;
        for uuid in [STATUS, TEXT_REPLY] {
            if let Ok(c) = find(uuid) {
                peripheral.subscribe(&c).await?;
            }
        }

        let (events, _) = broadcast::channel(64);
        let mut stream = peripheral.notifications().await?;
        let tx = events.clone();
        tokio::spawn(async move {
            while let Some(n) = stream.next().await {
                let event = match n.uuid {
                    STATUS => LinkEvent::Notification {
                        channel: Channel::Status,
                        bytes: n.value,
                    },
                    TEXT_REPLY => LinkEvent::Notification {
                        channel: Channel::Text,
                        bytes: n.value,
                    },
                    uuid => LinkEvent::Other {
                        uuid,
                        bytes: n.value,
                    },
                };
                let _ = tx.send(event);
            }
            let _ = tx.send(LinkEvent::Disconnected);
        });

        Ok(Link {
            name: found.name.clone(),
            peripheral,
            control,
            text,
            write_lock: Mutex::new(()),
            events,
        })
    }

    pub fn name(&self) -> &str {
        &self.name
    }

    pub fn events(&self) -> broadcast::Receiver<LinkEvent> {
        self.events.subscribe()
    }

    /// Binary packet to FEC7, waiting for the write response.
    pub async fn write_control(&self, bytes: &[u8]) -> Result<()> {
        let _guard = self.write_lock.lock().await;
        Ok(self
            .peripheral
            .write(&self.control, bytes, WriteType::WithResponse)
            .await?)
    }

    /// ASCII frame to FFF1, without response.
    pub async fn write_text(&self, bytes: &[u8]) -> Result<()> {
        Ok(self
            .peripheral
            .write(&self.text, bytes, WriteType::WithoutResponse)
            .await?)
    }

    pub async fn is_connected(&self) -> bool {
        self.peripheral.is_connected().await.unwrap_or(false)
    }

    /// Every characteristic the trigger exposes, with its service and properties.
    pub fn characteristics(&self) -> Vec<Characteristic> {
        self.peripheral.characteristics().into_iter().collect()
    }

    /// Reads a characteristic's current value (only meaningful for readable ones).
    pub async fn read(&self, characteristic: &Characteristic) -> Result<Vec<u8>> {
        Ok(self.peripheral.read(characteristic).await?)
    }

    /// Subscribes to every notifying or indicating characteristic, not just the two the protocol
    /// uses. Returns how many were subscribed.
    pub async fn subscribe_all(&self) -> Result<usize> {
        let mut count = 0;
        for c in self.peripheral.characteristics() {
            if c.properties
                .intersects(CharPropFlags::NOTIFY | CharPropFlags::INDICATE)
            {
                self.peripheral.subscribe(&c).await?;
                count += 1;
            }
        }
        Ok(count)
    }

    pub async fn close(&self) -> Result<()> {
        Ok(self.peripheral.disconnect().await?)
    }
}

/// A logged-in trigger with typed commands. Mirrors `TriggerClient` in `@amnar/core`.
pub struct Trigger {
    link: Link,
    authenticated: bool,
}

impl Trigger {
    /// Opens a link, logs in (factory password `000000`) and sets the trigger clock.
    pub async fn connect(found: &Found, password: &str) -> Result<Trigger> {
        Trigger::login(Link::open(found).await?, password).await
    }

    /// Logs in over an already open link.
    pub async fn login(link: Link, password: &str) -> Result<Trigger> {
        let mut events = link.events();

        // Acknowledge status frames like the Godox app does.
        let mut acks = link.events();
        let peripheral = link.peripheral.clone();
        let control = link.control.clone();
        tokio::spawn(async move {
            loop {
                match acks.recv().await {
                    Ok(LinkEvent::Notification {
                        channel: Channel::Status,
                        bytes,
                    }) if proto::parse_status(&bytes).is_some() => {
                        let _ = peripheral
                            .write(&control, &proto::STATUS_ACK, WriteType::WithResponse)
                            .await;
                    }
                    Ok(LinkEvent::Disconnected) | Err(broadcast::error::RecvError::Closed) => break,
                    _ => {}
                }
            }
        });

        link.write_text(&proto::password_frame(password, unix_seconds(), nonce()))
            .await?;
        // Firmware with the password check disabled may never answer; the app then just proceeds.
        let reply = tokio::time::timeout(Duration::from_secs(3), async {
            loop {
                match events.recv().await {
                    Ok(LinkEvent::Notification {
                        channel: Channel::Text,
                        bytes,
                    }) => {
                        return Some(String::from_utf8_lossy(&bytes).trim().to_owned());
                    }
                    Ok(LinkEvent::Disconnected) | Err(_) => return None,
                    Ok(_) => {}
                }
            }
        })
        .await
        .ok()
        .flatten();

        let authenticated = match reply {
            Some(r) if r.starts_with("PWOK") => true,
            Some(_) => {
                let _ = link.close().await;
                return Err(Error::WrongPassword);
            }
            None => false,
        };
        link.write_text(&proto::text_frame(
            proto::TextCommand::SyncTime,
            millis_since_2017_local(),
        ))
        .await?;
        Ok(Trigger {
            link,
            authenticated,
        })
    }

    pub fn name(&self) -> &str {
        self.link.name()
    }

    /// The underlying link, for raw access (the CLI's `monitor`).
    pub fn link(&self) -> &Link {
        &self.link
    }

    /// False when the trigger never answered the login frame (it still accepts commands then).
    pub fn authenticated(&self) -> bool {
        self.authenticated
    }

    pub async fn send_trigger(&self, settings: &proto::TriggerSettings) -> Result<()> {
        self.link
            .write_control(&proto::trigger_packet(settings))
            .await
    }

    pub async fn send_group(
        &self,
        group: proto::Group,
        settings: &proto::GroupSettings,
    ) -> Result<()> {
        self.link
            .write_control(&proto::group_packet(group, settings))
            .await
    }

    /// Sets the trigger clock (also sent after login).
    pub async fn sync_time(&self) -> Result<()> {
        self.link
            .write_text(&proto::text_frame(
                proto::TextCommand::SyncTime,
                millis_since_2017_local(),
            ))
            .await
    }

    /// Fires every enabled group once.
    pub async fn test_fire(&self) -> Result<()> {
        self.link
            .write_text(&proto::text_frame(
                proto::TextCommand::TestFire,
                millis_since_2017_local(),
            ))
            .await
    }

    pub async fn disconnect(&self) -> Result<()> {
        self.link.close().await
    }
}

fn unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

/// The app picks 1..=98 at random; sub-second clock noise is random enough here.
fn nonce() -> u8 {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.subsec_nanos());
    (nanos % 98) as u8 + 1
}

fn millis_since_2017_local() -> i64 {
    let epoch = chrono::NaiveDate::from_ymd_opt(2017, 1, 1)
        .and_then(|d| d.and_hms_opt(0, 0, 0))
        .expect("valid date");
    (chrono::Local::now().naive_local() - epoch).num_milliseconds()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn short_uuids_expand_to_bluetooth_base() {
        assert_eq!(CONTROL.to_string(), "0000fec7-0000-1000-8000-00805f9b34fb");
        assert_eq!(
            TEXT_REPLY.to_string(),
            "0000fff4-0000-1000-8000-00805f9b34fb"
        );
    }
}
