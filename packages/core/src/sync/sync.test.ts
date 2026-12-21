import { describe, expect, it } from 'vitest';
import { groupOf, initialSession, reduce } from '../domain/session';
import type { WireGroup, WireTrigger } from '../protocol';
import { TriggerClient, WrongPasswordError } from './client';
import { DeviceSync, toWireGroup } from './deviceSync';
import type { BleLink, Channel } from './link';

/** In-memory link that records writes and lets the test push notifications. */
function fakeLink(reply: string | null) {
  const listeners = new Set<(c: Channel, b: Uint8Array) => void>();
  const control: string[] = [];
  const text: string[] = [];
  const push = (c: Channel, s: string) =>
    listeners.forEach((cb) =>
      cb(
        c,
        Uint8Array.from(s, (ch) => ch.charCodeAt(0)),
      ),
    );
  const link: BleLink = {
    async writeControl(b) {
      control.push(Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''));
    },
    async writeText(b) {
      const s = String.fromCharCode(...b);
      text.push(s);
      if (s.includes(',Psub,') && reply !== null) queueMicrotask(() => push('text', reply));
    },
    onNotification(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    onDisconnected: () => () => {},
    async close() {},
  };
  return { link, control, text, push };
}

const clock = { now: () => new Date(2026, 0, 1), nonce: () => 5 };

describe('TriggerClient', () => {
  it('logs in, syncs the clock and acknowledges status frames', async () => {
    const f = fakeLink('PWOK,1234');
    const client = await TriggerClient.login(f.link, '000000', clock);
    expect(client.authenticated).toBe(true);
    expect(f.text[0]).toMatch(/^\d+,Psub,000000$/);
    expect(f.text[1]).toMatch(/^\d+,Sync$/);

    const seen: boolean[] = [];
    client.onStatus((r) => seen.push(r));
    f.push('status', '\xf0\xe0\x00\x01\x00\x00');
    expect(seen).toEqual([true]);
    expect(f.control).toEqual(['f0e0']);
  });

  it('rejects a wrong password', async () => {
    await expect(TriggerClient.login(fakeLink('ERR').link, '111111', clock)).rejects.toBeInstanceOf(
      WrongPasswordError,
    );
  });
});

describe('DeviceSync', () => {
  it('sends everything once, then only what changed', async () => {
    const sent: { trigger: WireTrigger[]; groups: string[][] } = { trigger: [], groups: [] };
    const sync = new DeviceSync(
      {
        sendTrigger: async (t) => void sent.trigger.push(t),
        sendGroups: async (g: readonly WireGroup[]) => void sent.groups.push(g.map((x) => x.group)),
      },
      (e) => {
        throw e;
      },
    );
    let s = initialSession();
    await sync.update(s);
    expect(sent.trigger).toHaveLength(1);
    expect(sent.groups[0]).toHaveLength(16);

    s = reduce(s, { type: 'nudge', id: 'B', tenths: 3 });
    await sync.update(s);
    expect(sent.trigger).toHaveLength(1);
    expect(sent.groups[1]).toEqual(['B']);

    // Hiding B turns it off on the trigger.
    s = reduce(s, { type: 'setVisibleCount', count: 1 });
    await sync.update(s);
    expect(sent.groups[2]).toEqual(['B', 'C']);
  });

  it('sends hidden groups as off', () => {
    const g = groupOf(initialSession(), 'A');
    expect(toWireGroup(g, { hidden: true }).mode).toEqual({ kind: 'off' });
    expect(toWireGroup(g, { beep: true }).beep).toBe(true);
    expect(toWireGroup(g).mode.kind).toBe('manual');
  });
});
