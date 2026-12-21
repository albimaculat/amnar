import {
  decodeText,
  groupPacket,
  millisSince2017Local,
  parseStatus,
  passwordFrame,
  STATUS_ACK,
  textFrame,
  triggerPacket,
  type WireGroup,
  type WireTrigger,
} from '../protocol';
import type { BleLink } from './link';

/** The trigger answered the login with something other than PWOK. The UI translates it. */
export class WrongPasswordError extends Error {
  constructor() {
    super('wrongPassword');
  }
}

type Clock = { now: () => Date; nonce: () => number };
const systemClock: Clock = {
  now: () => new Date(),
  nonce: () => 1 + Math.floor(Math.random() * 98),
};

/**
 * A logged-in trigger. Same sequence as the Godox app: login on FFF1, wait up to 3 s for
 * `PWOK`, set the clock, and acknowledge every status frame. Mirrors `Trigger` in amnar-ble.
 */
export class TriggerClient {
  private statusListeners = new Set<(ready: boolean) => void>();
  private constructor(
    private readonly link: BleLink,
    readonly authenticated: boolean,
    private readonly clock: Clock,
  ) {
    link.onNotification((channel, bytes) => {
      if (channel !== 'status') return;
      const status = parseStatus(bytes);
      if (!status) return;
      for (const cb of this.statusListeners) cb(status.ready);
      void link.writeControl(STATUS_ACK).catch(() => {});
    });
  }

  static async login(
    link: BleLink,
    password: string,
    clock: Clock = systemClock,
  ): Promise<TriggerClient> {
    const reply = new Promise<string | null>((resolve) => {
      const done = (answer: string | null) => {
        off();
        clearTimeout(timer);
        resolve(answer);
      };
      const off = link.onNotification(
        (channel, bytes) => channel === 'text' && done(decodeText(bytes)),
      );
      // Firmware with the password check off may never answer; the Godox app then proceeds.
      const timer = setTimeout(() => done(null), 3000);
    });
    const now = clock.now();
    await link.writeText(passwordFrame(password, Math.floor(now.getTime() / 1000), clock.nonce()));
    const answer = await reply;
    if (answer !== null && !answer.startsWith('PWOK')) {
      await link.close();
      throw new WrongPasswordError();
    }
    await link.writeText(textFrame('sync', millisSince2017Local(clock.now())));
    return new TriggerClient(link, answer !== null, clock);
  }

  onStatus(cb: (ready: boolean) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  onDisconnected(cb: () => void): () => void {
    return this.link.onDisconnected(cb);
  }

  sendTrigger(settings: WireTrigger) {
    return this.link.writeControl(triggerPacket(settings));
  }

  /** Writes groups one at a time; each waits for the previous write's ack. */
  async sendGroups(groups: readonly WireGroup[]) {
    for (const g of groups) await this.link.writeControl(groupPacket(g));
  }

  testFire() {
    return this.link.writeText(textFrame('test', millisSince2017Local(this.clock.now())));
  }

  close() {
    return this.link.close();
  }
}
