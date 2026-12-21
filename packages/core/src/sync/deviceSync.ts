import type { WireGroup, WireTrigger } from '../protocol';
import type { Group, Session } from '../domain/session';

/** The trigger's view of a group. Hidden groups are sent as off, like the Godox app. The group
 *  beep byte mirrors the trigger-wide switch: the hardware ignores it, but it keeps the two
 *  consistent for any flash that might read it. */
export function toWireGroup(g: Group, { hidden = false, beep = false } = {}): WireGroup {
  const mode: WireGroup['mode'] = hidden
    ? { kind: 'off' }
    : g.mode === 'manual'
      ? { kind: 'manual', tenthsBelowFull: g.power }
      : g.mode === 'ttl'
        ? { kind: 'ttl', tenths: g.ttl }
        : { kind: 'off' };
  return { group: g.id, mode, lamp: g.lamp, beep };
}

export const toWireTrigger = (m: Session['master']): WireTrigger => ({
  beep: m.beep,
  modelingLamp: m.lamp,
  standby: m.standby,
});

/** The subset of TriggerClient the sync needs, so it can be tested without Bluetooth. */
export type SyncTarget = {
  sendTrigger(s: WireTrigger): Promise<void>;
  sendGroups(g: readonly WireGroup[]): Promise<void>;
};

/**
 * Keeps a trigger in step with the session. Only changed groups go out, one batch at a time:
 * while a write is in flight newer edits pile up and the latest state is sent next, so a fader
 * drag never queues stale packets. A new instance (one per connection) sends everything.
 */
export class DeviceSync {
  private latest: Session | null = null;
  private sentGroups = new Map<string, string>();
  private sentTrigger: string | null = null;
  private busy = false;

  constructor(
    private readonly target: SyncTarget,
    private readonly onError: (error: unknown) => void,
  ) {}

  /** Call with every new session; returns when the trigger has caught up (or failed). */
  async update(session: Session): Promise<void> {
    this.latest = session;
    if (this.busy) return;
    this.busy = true;
    try {
      for (;;) {
        const s = this.latest;
        const trigger = toWireTrigger(s.master);
        const triggerKey = JSON.stringify(trigger);
        const changed = s.groups
          .map((g, i) => toWireGroup(g, { hidden: i >= s.visibleCount, beep: s.master.beep }))
          .filter((g) => this.sentGroups.get(g.group) !== JSON.stringify(g));
        if (triggerKey === this.sentTrigger && changed.length === 0) break;
        // Trigger-wide settings first, like the Godox app.
        if (triggerKey !== this.sentTrigger) {
          await this.target.sendTrigger(trigger);
          this.sentTrigger = triggerKey;
        }
        if (changed.length) {
          await this.target.sendGroups(changed);
          for (const g of changed) this.sentGroups.set(g.group, JSON.stringify(g));
        }
      }
    } catch (e) {
      this.onError(e);
    } finally {
      this.busy = false;
    }
  }
}
