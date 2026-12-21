// What a platform must provide to talk to a trigger. Desktop implements it with Tauri + the
// Rust amnar-ble crate, mobile with react-native-ble-plx. Everything above it is shared.

export type Channel = 'status' | 'text';

export type TriggerInfo = { name: string; rssi: number | null };

/** An open GATT connection: bytes in, bytes out, nothing protocol-specific. */
export interface BleLink {
  /** Binary packet to FEC7; resolves after the trigger's write response. */
  writeControl(bytes: Uint8Array): Promise<void>;
  /** ASCII frame to FFF1, without response. */
  writeText(bytes: Uint8Array): Promise<void>;
  /** FEC8 (`status`) and FFF4 (`text`) notifications. Returns an unsubscribe function. */
  onNotification(cb: (channel: Channel, bytes: Uint8Array) => void): () => void;
  onDisconnected(cb: () => void): () => void;
  close(): Promise<void>;
}

export interface BleTransport {
  /** Godox triggers in range, strongest first. */
  scan(seconds: number): Promise<TriggerInfo[]>;
  /** Connects to a trigger from the last scan and subscribes to its notifications. */
  open(name: string): Promise<BleLink>;
}

/** Transport failures the UI can translate; anything else is shown as its message. */
export type TransportErrorCode =
  'bluetoothOff' | 'bluetoothTimeout' | 'noPermission' | 'triggerGone' | 'unsupported';

export class TransportError extends Error {
  constructor(
    readonly code: TransportErrorCode,
    readonly detail: { name?: string } = {},
  ) {
    super(code);
  }
}
