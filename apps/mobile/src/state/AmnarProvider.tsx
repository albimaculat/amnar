import type { Action, GroupId, Session, TriggerInfo } from '@amnar/core';
import { useLanguage } from '@amnar/i18n';
import { useSession, useTrigger, type KeyValueStore, type LinkState } from '@amnar/react';
import Storage from 'expo-sqlite/kv-store';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { plxTransport } from '@amnar/react-native';

const LAST_TRIGGER = 'amnar.lastTrigger';
const PASSWORD = 'amnar.password';

/** SQLite-backed, synchronous: the session is restored before the first render. */
const store: KeyValueStore = {
  getItem: (key) => Storage.getItemSync(key),
  setItem: (key, value) => Storage.setItemSync(key, value),
};

type Amnar = {
  session: Session;
  dispatch: (action: Action) => void;
  link: LinkState;
  ready: boolean | null;
  found: TriggerInfo[];
  password: string;
  setPassword: (p: string) => void;
  error: string | null;
  scan: () => Promise<TriggerInfo[]>;
  connect: (name: string) => Promise<boolean>;
  testFire: () => void;
  /** Last group opened in the detail sheet; highlighted in the list. */
  selected: GroupId;
  setSelected: (id: GroupId) => void;
};

const AmnarContext = createContext<Amnar | null>(null);

export function useAmnar(): Amnar {
  const ctx = use(AmnarContext);
  if (!ctx) throw new Error('useAmnar outside AmnarProvider');
  return ctx;
}

/** Session, trigger connection and preferences for every screen. Reconnects on launch. */
export function AmnarProvider({ children }: { children: ReactNode }) {
  const [session, dispatch] = useSession(store);
  useLanguage(session.language);
  const [password, setPassword] = useState(() => store.getItem(PASSWORD) ?? '000000');
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<GroupId>('A');

  const showError = useCallback((msg: string) => {
    setError(msg);
    setTimeout(() => setError((e) => (e === msg ? null : e)), 6000);
  }, []);

  const trigger = useTrigger(plxTransport, session, showError);
  const { connect: connectTrigger, scan } = trigger;

  const connect = useCallback(
    async (name: string) => {
      const ok = await connectTrigger(name, password);
      if (ok) {
        store.setItem(LAST_TRIGGER, name);
        store.setItem(PASSWORD, password);
      }
      return ok;
    },
    [connectTrigger, password],
  );

  // Once on launch: reconnect to the last trigger, or the only one in range.
  const launched = useRef(false);
  useEffect(() => {
    if (launched.current) return;
    launched.current = true;
    void (async () => {
      const list = await scan();
      const last = store.getItem(LAST_TRIGGER);
      const target = list.find((t) => t.name === last) ?? (list.length === 1 ? list[0] : undefined);
      if (target) await connect(target.name);
    })();
  }, [scan, connect]);

  const value: Amnar = {
    session,
    dispatch,
    link: trigger.link,
    ready: trigger.ready,
    found: trigger.found,
    password,
    setPassword,
    error,
    scan,
    connect,
    testFire: trigger.testFire,
    selected,
    setSelected,
  };
  return <AmnarContext value={value}>{children}</AmnarContext>;
}
