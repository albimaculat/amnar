import { z } from 'zod';

// Wire protocol of Godox X-system Bluetooth triggers (X2T, XPro II, X3 Pro).
// docs/PROTOCOL.md is the reference. Mirrors crates/amnar-protocol; both are checked against
// fixtures/protocol-vectors.json so they cannot drift apart.

const bt = (short: string) => `0000${short}-0000-1000-8000-00805f9b34fb`;

/** GATT services and characteristics of a Godox trigger, as full 128-bit UUIDs. */
export const GATT = {
  /** Binary packets (A0 / A1) go to `control`, written with response; status notifies on `status`. */
  controlService: bt('fec0'),
  control: bt('fec7'),
  status: bt('fec8'),
  /** ASCII commands (login, test fire, clock) go to `text` without response; replies on `textReply`. */
  textService: bt('fff0'),
  text: bt('fff1'),
  textReply: bt('fff4'),
} as const;

/** Group byte: 0-9 are 0x00-0x09, A-F are 0x0A-0x0F. */
export function groupByte(id: string): number {
  const c = id.toUpperCase();
  if (/^[0-9]$/.test(c)) return Number(c);
  if (/^[A-F]$/.test(c)) return 0x0a + c.charCodeAt(0) - 65;
  throw new Error(`invalid group ${id}`);
}

/** What the trigger needs for one group, in wire terms. */
export const WireGroupSchema = z.object({
  group: z.string().regex(/^[0-9A-Fa-f]$/),
  mode: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('manual'), tenthsBelowFull: z.number().int().min(0).max(90) }),
    z.object({ kind: z.literal('ttl'), tenths: z.number().int().min(-30).max(30) }),
    z.object({ kind: z.literal('off') }),
  ]),
  lamp: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('off') }),
    z.object({ kind: z.literal('prop') }),
    z.object({ kind: z.literal('fixed'), percent: z.number().int().min(0).max(100) }),
  ]),
  beep: z.boolean(),
});
export type WireGroup = z.infer<typeof WireGroupSchema>;

export const WireTriggerSchema = z.object({
  beep: z.boolean(),
  modelingLamp: z.boolean(),
  standby: z.boolean(),
});
export type WireTrigger = z.infer<typeof WireTriggerSchema>;

/** Dallas/Maxim CRC-8 (poly 0x31 reflected, init 0), closing every binary packet. */
export function crc8(bytes: ArrayLike<number>): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] ?? 0;
    for (let b = 0; b < 8; b++) crc = crc & 1 ? (crc >> 1) ^ 0x8c : crc >> 1;
  }
  return crc;
}

const seal = (body: number[]) => Uint8Array.from([...body, crc8(body)]);
const bool = (b: boolean) => (b ? 1 : 0);

/** `F0 A1 07 group mode power lamp_level beep lamp_mode ttl crc`, written to FEC7. */
export function groupPacket(g: WireGroup): Uint8Array {
  // The Godox app sends 0x32 as power for TTL and Off.
  const [mode, power, ttl] =
    g.mode.kind === 'manual'
      ? [0x01, g.mode.tenthsBelowFull, 0]
      : g.mode.kind === 'ttl'
        ? [0x00, 0x32, g.mode.tenths >= 0 ? g.mode.tenths : 0x80 | -g.mode.tenths]
        : [0x03, 0x32, 0];
  const [lampMode, lampLevel] =
    g.lamp.kind === 'off'
      ? [0, 0]
      : g.lamp.kind === 'prop'
        ? [1, 0]
        : [2, Math.min(g.lamp.percent, 100)];
  return seal([
    0xf0,
    0xa1,
    0x07,
    groupByte(g.group),
    mode,
    power,
    lampLevel,
    bool(g.beep),
    lampMode,
    ttl,
  ]);
}

/** `F0 A0 0A channel beep lamp step multi times hz multi_power standby step_count crc`.
 *  Channel 0xFF leaves the trigger's channel alone; multi fields carry the app's defaults. */
export function triggerPacket(s: WireTrigger): Uint8Array {
  return seal([
    0xf0,
    0xa0,
    0x0a,
    0xff,
    bool(s.beep),
    bool(s.modelingLamp),
    0,
    0,
    10,
    10,
    50,
    bool(s.standby),
    0,
  ]);
}

/** Written to FEC7 after every `F0 E0` status notification. */
export const STATUS_ACK = Uint8Array.from([0xf0, 0xe0]);

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

/** Login frame for FFF1; the trigger answers `PWOK,<code>` on FFF4 when the password matches. */
export function passwordFrame(password: string, unixSeconds: number, nonce: number): Uint8Array {
  const token = 1_000_000 - (nonce * 10_000 + (unixSeconds % 10_000));
  return ascii(`${token},Psub,${password}`);
}

export type TextCommand = 'test' | 'sync';

/** FFF1 command carrying milliseconds since 2017-01-01 00:00 local time. */
export function textFrame(command: TextCommand, millisSince2017Local: number): Uint8Array {
  return ascii(`${millisSince2017Local},${command === 'test' ? 'Test' : 'Sync'}`);
}

export const millisSince2017Local = (now = new Date()) =>
  now.getTime() - new Date(2017, 0, 1).getTime();

/** FEC8 notification `F0 E0 xx ready xx xx`: the flashes have recycled. */
export function parseStatus(bytes: ArrayLike<number>): { ready: boolean } | null {
  return bytes.length === 6 && bytes[0] === 0xf0 && bytes[1] === 0xe0
    ? { ready: bytes[3] === 1 }
    : null;
}

/** Advertised names of Godox triggers, e.g. `GDBA-1A2B`. Same filter as the Godox app. */
export const isTriggerName = (name: string) =>
  name.includes('-') && (name.startsWith('GD') || name.startsWith('Ami'));

export const decodeText = (bytes: ArrayLike<number>) =>
  String.fromCharCode(...Array.from(bytes))
    .replace(/[\s\x00-\x1f]+/g, ' ')
    .trim();
