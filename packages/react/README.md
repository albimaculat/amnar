# @amnar/react (private)

React hooks shared by the Amnar desktop (Tauri, DOM) and mobile (Expo, React Native) apps. Not
published to npm.

| Export                                    | What                                                                                      |
| ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| `useSession(store)`                       | Session state on the `@amnar/core` reducer, restored from and saved to a `KeyValueStore`. |
| `useTrigger(transport, session, onError)` | Scan, login, one `DeviceSync` per connection, connection state (`LinkState`).             |
| `errorMessage(e)`                         | User-facing text for any error, translated through `@amnar/i18n`.                         |

Storage is injected: `localStorage` on desktop, `expo-sqlite/kv-store` on mobile.
