import {
  DeviceSync,
  TriggerClient,
  type BleTransport,
  type Session,
  type TriggerInfo,
} from '@amnar/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { i18n } from '@amnar/i18n';
import { errorMessage } from './errors';

/** Connection state shown in the apps' top bars. */
export type LinkState =
  | { kind: 'idle' }
  | { kind: 'scanning' }
  | { kind: 'connecting'; name: string }
  | { kind: 'connected'; name: string; authenticated: boolean };

/**
 * Connection lifecycle on top of any BleTransport: scan, login through the core's
 * TriggerClient, and a fresh DeviceSync per connection that follows every session change.
 */
export function useTrigger(
  transport: BleTransport,
  session: Session,
  onError: (msg: string) => void,
) {
  const [link, setLink] = useState<LinkState>({ kind: 'idle' });
  const [found, setFound] = useState<TriggerInfo[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  const client = useRef<TriggerClient | null>(null);
  const sync = useRef<DeviceSync | null>(null);
  const latest = useRef(session);
  latest.current = session;
  const report = useRef(onError);
  report.current = onError;

  useEffect(() => {
    void sync.current?.update(session);
  }, [session]);

  const connect = useCallback(
    async (name: string, password: string) => {
      setLink({ kind: 'connecting', name });
      try {
        await client.current?.close().catch(() => {});
        const c = await TriggerClient.login(await transport.open(name), password);
        client.current = c;
        c.onStatus(setReady);
        c.onDisconnected(() => {
          if (client.current !== c) return;
          client.current = null;
          sync.current = null;
          setLink({ kind: 'idle' });
          setReady(null);
          report.current(i18n.t('errors.disconnected'));
        });
        sync.current = new DeviceSync(c, (e) => report.current(errorMessage(e)));
        void sync.current.update(latest.current);
        setLink({ kind: 'connected', name, authenticated: c.authenticated });
        return true;
      } catch (e) {
        setLink({ kind: 'idle' });
        report.current(errorMessage(e));
        return false;
      }
    },
    [transport],
  );

  const scan = useCallback(async () => {
    setLink({ kind: 'scanning' });
    try {
      const list = await transport.scan(4);
      setFound(list);
      return list;
    } catch (e) {
      report.current(errorMessage(e));
      return [];
    } finally {
      setLink((l) => (l.kind === 'scanning' ? { kind: 'idle' } : l));
    }
  }, [transport]);

  const testFire = useCallback(() => {
    client.current?.testFire().catch((e: unknown) => report.current(errorMessage(e)));
  }, []);

  return { link, found, ready, scan, connect, testFire };
}
