import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { BleLink, BleTransport, Channel, TriggerInfo } from '@amnar/core';
import { z } from 'zod';

// BleTransport over the Tauri commands in src-tauri/src/lib.rs (Rust amnar-ble underneath).
// Replies and events cross a process boundary, so they are parsed here.

const TriggerInfoSchema = z.object({ name: z.string(), rssi: z.number().nullable() });
const NotificationSchema = z.object({
  channel: z.enum(['status', 'text']),
  bytes: z.array(z.number().int().min(0).max(255)),
});

type Listener<T extends unknown[]> = Set<(...args: T) => void>;

function createLink(): BleLink {
  const notify: Listener<[Channel, Uint8Array]> = new Set();
  const gone: Listener<[]> = new Set();
  const unlisten = [
    listen('link://notification', (e) => {
      const n = NotificationSchema.safeParse(e.payload);
      if (n.success) notify.forEach((cb) => cb(n.data.channel, Uint8Array.from(n.data.bytes)));
    }),
    listen('link://disconnected', () => gone.forEach((cb) => cb())),
  ];
  const stop = () => unlisten.forEach((p) => void p.then((off) => off()));
  gone.add(stop);

  return {
    writeControl: (bytes) => invoke('write_control', { bytes: Array.from(bytes) }),
    writeText: (bytes) => invoke('write_text', { bytes: Array.from(bytes) }),
    onNotification(cb) {
      notify.add(cb);
      return () => notify.delete(cb);
    },
    onDisconnected(cb) {
      gone.add(cb);
      return () => gone.delete(cb);
    },
    async close() {
      stop();
      await invoke('close');
    },
  };
}

export const tauriTransport: BleTransport = {
  async scan(seconds): Promise<TriggerInfo[]> {
    return z.array(TriggerInfoSchema).parse(await invoke('scan', { seconds }));
  },
  async open(name) {
    // Subscribe before opening so no early notification (the login reply) is missed.
    const link = createLink();
    try {
      await invoke('open', { name });
    } catch (e) {
      await link.close().catch(() => {});
      throw e;
    }
    return link;
  },
};
