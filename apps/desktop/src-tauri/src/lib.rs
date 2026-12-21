//! Tauri backend: a Bluetooth transport and nothing else.
//!
//! The TypeScript core (`@amnar/core`) builds every packet and runs the login; this side scans,
//! opens the GATT link, writes the bytes it is given and forwards notifications as
//! `link://notification` / `link://disconnected` events. Mobile does the same with
//! react-native-ble-plx, so the protocol lives in one place.

use std::sync::Arc;
use std::time::Duration;

use amnar_ble::{Channel, Found, Link, LinkEvent};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Mutex;

#[derive(Default)]
struct AppState {
    found: Mutex<Vec<Found>>,
    link: Mutex<Option<Arc<Link>>>,
}

#[derive(Debug, thiserror::Error)]
enum CommandError {
    #[error(transparent)]
    Ble(#[from] amnar_ble::Error),
    #[error("not connected to a trigger")]
    NotConnected,
    #[error("trigger `{0}` not found, scan again")]
    UnknownTrigger(String),
}

impl Serialize for CommandError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}

type CommandResult<T> = Result<T, CommandError>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TriggerInfo {
    name: String,
    rssi: Option<i16>,
}

/// Payload of `link://notification`, parsed by `tauriLink.ts`.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct NotificationPayload {
    channel: &'static str,
    bytes: Vec<u8>,
}

async fn current(state: &AppState) -> CommandResult<Arc<Link>> {
    state
        .link
        .lock()
        .await
        .clone()
        .ok_or(CommandError::NotConnected)
}

#[tauri::command]
async fn scan(state: State<'_, AppState>, seconds: u64) -> CommandResult<Vec<TriggerInfo>> {
    let found = amnar_ble::scan(Duration::from_secs(seconds.clamp(1, 15))).await?;
    let infos = found
        .iter()
        .map(|f| TriggerInfo {
            name: f.name.clone(),
            rssi: f.rssi,
        })
        .collect();
    *state.found.lock().await = found;
    Ok(infos)
}

/// Opens the GATT link to a trigger found by the last scan and starts forwarding notifications.
#[tauri::command]
async fn open(app: AppHandle, state: State<'_, AppState>, name: String) -> CommandResult<()> {
    let target = state
        .found
        .lock()
        .await
        .iter()
        .find(|f| f.name == name)
        .cloned()
        .ok_or_else(|| CommandError::UnknownTrigger(name.clone()))?;

    if let Some(old) = state.link.lock().await.take() {
        let _ = old.close().await;
    }
    let link = Arc::new(Link::open(&target).await?);

    let mut events = link.events();
    tokio::spawn(async move {
        while let Ok(event) = events.recv().await {
            match event {
                LinkEvent::Notification { channel, bytes } => {
                    let channel = match channel {
                        Channel::Status => "status",
                        Channel::Text => "text",
                    };
                    let _ = app.emit(
                        "link://notification",
                        NotificationPayload { channel, bytes },
                    );
                }
                // Only produced after subscribe_all, which the app never calls.
                LinkEvent::Other { .. } => {}
                LinkEvent::Disconnected => {
                    let _ = app.emit("link://disconnected", ());
                    break;
                }
            }
        }
    });

    *state.link.lock().await = Some(link);
    Ok(())
}

#[tauri::command]
async fn close(state: State<'_, AppState>) -> CommandResult<()> {
    if let Some(link) = state.link.lock().await.take() {
        link.close().await?;
    }
    Ok(())
}

#[tauri::command]
async fn write_control(state: State<'_, AppState>, bytes: Vec<u8>) -> CommandResult<()> {
    current(&state).await?.write_control(&bytes).await?;
    Ok(())
}

#[tauri::command]
async fn write_text(state: State<'_, AppState>, bytes: Vec<u8>) -> CommandResult<()> {
    current(&state).await?.write_text(&bytes).await?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            scan,
            open,
            close,
            write_control,
            write_text
        ])
        .run(tauri::generate_context!())
        .expect("error while running Amnar");
}
