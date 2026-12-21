import { describe, expect, it } from 'vitest';
import vectors from '../../fixtures/protocol-vectors.json';
import {
  crc8,
  groupPacket,
  parseStatus,
  passwordFrame,
  textFrame,
  triggerPacket,
  WireGroupSchema,
  WireTriggerSchema,
} from './index';

// The same fixture is checked by crates/amnar-protocol/tests/vectors.rs.
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const text = (b: Uint8Array) => String.fromCharCode(...b);

describe('protocol matches the Rust implementation', () => {
  it.each(vectors.group)('group $group $mode.kind', (v) => {
    expect(hex(groupPacket(WireGroupSchema.parse(v)))).toBe(v.hex);
  });
  it.each(vectors.trigger)('trigger %#', (v) =>
    expect(hex(triggerPacket(WireTriggerSchema.parse(v)))).toBe(v.hex),
  );
  it.each(vectors.password)('password %#', (v) =>
    expect(text(passwordFrame(v.password, v.unixSeconds, v.nonce))).toBe(v.text),
  );
  it.each(vectors.text)('text $command', (v) =>
    expect(text(textFrame(v.command === 'test' ? 'test' : 'sync', v.millis))).toBe(v.text),
  );
  it.each(vectors.status)('status $hex', (v) =>
    expect(parseStatus(bytes(v.hex))?.ready ?? null).toBe(v.ready),
  );
  it.each(vectors.crc)('crc $hex', (v) => expect(crc8(bytes(v.hex))).toBe(v.crc));
});
