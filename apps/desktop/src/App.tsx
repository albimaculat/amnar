import { GROUP_IDS, groupOf, GroupIdSchema, visibleGroups, type GroupId } from '@amnar/core';
import { useLanguage } from '@amnar/i18n';
import { useSession, useTrigger, type KeyValueStore } from '@amnar/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { tauriTransport } from './bridge/tauriLink';
import { ConnectDialog, StudioDialog } from './components/Dialogs';
import { FocusPanel } from './components/FocusPanel';
import { GroupStrip, MasterStrip } from './components/Strips';
import { TopBar } from './components/TopBar';
import type { Editing } from './components/view';

const LAST_TRIGGER = 'amnar.lastTrigger';
const PASSWORD = 'amnar.password';

const readPref = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const writePref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not fatal: the value just won't be remembered.
  }
};

/** localStorage can throw (private mode, quota); treat that as an empty store. */
const store: KeyValueStore = {
  getItem: (key) => readPref(key, '') || null,
  setItem: writePref,
};

export function App() {
  const [session, dispatch] = useSession(store);
  useLanguage(session.language);
  useEffect(() => {
    document.documentElement.lang = session.language;
  }, [session.language]);
  const [selected, setSelected] = useState<GroupId>('A');
  const [editing, setEditing] = useState<Editing>(null);
  const [help, setHelp] = useState(false);
  const [overlay, setOverlay] = useState<'studio' | 'connect' | null>(null);
  const [password, setPassword] = useState(() => readPref(PASSWORD, '000000'));
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const strips = useRef<HTMLDivElement>(null);

  const showError = useCallback((msg: string) => {
    setError(msg);
    window.setTimeout(() => setError((e) => (e === msg ? null : e)), 6000);
  }, []);

  const {
    link,
    found,
    ready,
    scan: scanTriggers,
    connect: connectTrigger,
    testFire: fire,
  } = useTrigger(tauriTransport, session, showError);

  const connect = useCallback(
    async (name: string) => {
      if (await connectTrigger(name, password)) {
        writePref(LAST_TRIGGER, name);
        writePref(PASSWORD, password);
        setOverlay(null);
      }
    },
    [connectTrigger, password],
  );

  /** Scans; with `autoConnect`, reconnects to the last trigger (or the only one in range). */
  const scan = useCallback(
    async (autoConnect: boolean) => {
      const list = await scanTriggers();
      const last = readPref(LAST_TRIGGER, '');
      const target = list.find((t) => t.name === last) ?? (list.length === 1 ? list[0] : undefined);
      if (autoConnect && target) await connect(target.name);
      else setOverlay('connect');
    },
    [scanTriggers, connect],
  );

  // Once on launch, even under StrictMode's double effects.
  const launched = useRef(false);
  useEffect(() => {
    if (launched.current) return;
    launched.current = true;
    void scan(true);
  }, [scan]);

  const testFire = useCallback(() => {
    setFlash(true);
    window.setTimeout(() => setFlash(false), 140);
    fire();
  }, [fire]);

  // Hiding channels in settings must not leave the focus panel on a hidden group.
  useEffect(() => {
    if (GROUP_IDS.indexOf(selected) >= session.visibleCount) setSelected('A');
  }, [selected, session.visibleCount]);

  const select = useCallback((id: GroupId) => {
    setSelected(id);
    strips.current
      ?.querySelector(`[data-group="${id}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, []);

  // Keyboard map; the legend lives in FocusPanel.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') {
        setOverlay(null);
        setHelp(false);
        return;
      }
      if (overlay) return;
      const g = groupOf(session, selected);
      const ids = GROUP_IDS.slice(0, session.visibleCount);
      const idx = ids.indexOf(selected);
      const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const groupKey = GroupIdSchema.safeParse(key);

      if (key === 'ArrowUp' || key === 'ArrowDown') {
        const up = key === 'ArrowUp';
        const n = e.shiftKey ? 1 : e.altKey ? 10 : 3;
        if (e.metaKey || e.ctrlKey) dispatch({ type: 'shiftAll', tenths: up ? n : -n });
        else if (n === 3) dispatch({ type: 'stepThird', id: selected, up });
        else dispatch({ type: 'nudge', id: selected, tenths: up ? n : -n });
      } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const next =
          ids[Math.min(ids.length - 1, Math.max(0, idx + (key === 'ArrowRight' ? 1 : -1)))];
        if (next) select(next);
      } else if (groupKey.success && ids.includes(groupKey.data) && !e.metaKey && !e.ctrlKey)
        select(groupKey.data);
      else if (key === 'M') dispatch({ type: 'setMode', id: selected, mode: 'manual' });
      else if (key === 'T') dispatch({ type: 'setMode', id: selected, mode: 'ttl' });
      else if (key === 'O') dispatch({ type: 'setMode', id: selected, mode: 'off' });
      else if (key === 'L') dispatch({ type: 'cycleLamp', id: selected });
      else if (key === 'S') dispatch({ type: 'setMaster', patch: { beep: !session.master.beep } });
      else if (key === 'N') setEditing({ field: 'name', place: 'focus', id: selected });
      else if (key === 'K') {
        const right = ids[idx + 1];
        if (right) dispatch({ type: 'toggleLink', a: selected, b: right });
      } else if (key === '?') setHelp((h) => !h);
      else if (key === 'Enter' && g.mode !== 'off')
        setEditing({ field: 'value', place: 'focus', id: selected });
      else if (key === ' ' && link.kind === 'connected') testFire();
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, selected, overlay, link.kind, select, testFire]);

  return (
    <div className={`flex h-full flex-col ${flash ? 'flash-ring' : ''}`}>
      <TopBar
        link={link}
        ready={ready}
        standby={session.master.standby}
        error={error}
        onBluetooth={() => {
          setOverlay('connect');
          if (found.length === 0) void scan(false);
        }}
        onTest={testFire}
        onSettings={() => setOverlay(overlay === 'studio' ? null : 'studio')}
      />
      <div className="relative flex min-h-0 flex-1">
        <MasterStrip session={session} dispatch={dispatch} />
        <div
          ref={strips}
          className={`flex min-w-0 flex-1 overflow-x-auto border-r border-line [scrollbar-color:#333_#000] [scrollbar-width:thin] ${
            session.master.standby ? 'opacity-35' : ''
          }`}
        >
          {visibleGroups(session).map((g) => (
            <GroupStrip
              key={g.id}
              g={g}
              session={session}
              selected={g.id === selected}
              editing={editing}
              setEditing={setEditing}
              onSelect={() => setSelected(g.id)}
              dispatch={dispatch}
            />
          ))}
        </div>
        <div className={`flex w-[420px] flex-none ${session.master.standby ? 'opacity-35' : ''}`}>
          <FocusPanel
            g={groupOf(session, selected)}
            session={session}
            editing={editing}
            setEditing={setEditing}
            dispatch={dispatch}
            onOpenStudio={() => setOverlay('studio')}
            help={help}
            setHelp={setHelp}
          />
        </div>

        {overlay === 'studio' && (
          <StudioDialog session={session} dispatch={dispatch} onClose={() => setOverlay(null)} />
        )}
        {overlay === 'connect' && (
          <ConnectDialog
            found={found}
            scanning={link.kind === 'scanning'}
            connectingTo={link.kind === 'connecting' ? link.name : null}
            password={password}
            onPassword={setPassword}
            onScan={() => void scan(false)}
            onConnect={(name) => void connect(name)}
            onClose={() => setOverlay(null)}
          />
        )}
      </div>
    </div>
  );
}
