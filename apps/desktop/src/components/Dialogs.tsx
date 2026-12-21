import { LANGUAGES, useTranslation } from '@amnar/i18n';
import { useState, type ReactNode } from 'react';
import {
  CATALOG,
  CATEGORIES,
  fraction,
  GROUP_IDS,
  type Session,
  type TriggerInfo,
} from '@amnar/core';
import { Segmented } from './controls';
import type { Dispatch } from './view';

/** Full-height overlay over the work area, closed with × or Escape (handled by App). */
function Overlay({
  title,
  onClose,
  children,
  aside,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col gap-3.5 bg-bg px-[22px] py-[18px]">
      <div className="flex items-center gap-4 text-[15px]">
        <span>{title}</span>
        <span className="ml-auto">{aside}</span>
        <button className="w-[30px] text-[22px] text-mid hover:text-fg" onClick={onClose}>
          ×
        </button>
      </div>
      {children}
    </div>
  );
}

/** Settings: how many channels the UI shows, and the lights the user owns (only those appear in
 *  each group's model picker). */
export function StudioDialog({
  session,
  dispatch,
  onClose,
}: {
  session: Session;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  return (
    <Overlay
      title={t('common.settings')}
      onClose={onClose}
      aside={
        <input
          autoFocus
          type="search"
          placeholder={t('settings.searchModel')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-[30px] w-60 rounded-ctl border border-line2 bg-bg px-2.5 text-[13px] text-fg outline-none focus:border-[#666]"
        />
      }
    >
      <LanguagePicker session={session} dispatch={dispatch} />
      <ChannelCount session={session} dispatch={dispatch} />
      <div className="mt-2 text-[15px]">
        {t('settings.studio')}{' '}
        <span className="text-dim">{t('settings.selected', { count: session.studio.length })}</span>
      </div>
      <div className="grid flex-1 grid-cols-3 gap-x-7 overflow-auto">
        {CATEGORIES.map((cat) => {
          const models = CATALOG.filter(
            (m) => m.category === cat && (!query || m.name.toLowerCase().includes(query)),
          );
          return (
            <div key={cat}>
              <div className="mb-1 border-b border-line pt-1 pb-2 text-[11px] tracking-[0.08em] text-dim">
                {t(`settings.categories.${cat}`).toUpperCase()}
              </div>
              {models.length === 0 && <div className="text-dim">{t('settings.nothing')}</div>}
              {models.map((m) => {
                const owned = session.studio.includes(m.id);
                return (
                  <button
                    key={m.id}
                    className={`grid w-full grid-cols-[16px_1fr_auto] items-center gap-2.5 border-b border-[#0c0c0c] py-1.5 text-left text-[13px] hover:text-fg ${owned ? 'text-fg' : 'text-mid'}`}
                    onClick={() => dispatch({ type: 'toggleOwned', model: m.id })}
                  >
                    <i
                      className={`block h-3.5 w-3.5 rounded-[3px] border ${owned ? 'border-fg bg-fg shadow-[inset_0_0_0_3px_#000]' : 'border-[#444]'}`}
                    />
                    <span>{m.name}</span>
                    <span className="text-dim">
                      {m.ws ? `${m.ws} Ws · ` : ''}
                      {fraction(m.floor)}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="text-xs text-dim">{t('settings.studioHint')}</div>
    </Overlay>
  );
}

/** − N + for the number of channels shown, with the letters that will be visible. */
function ChannelCount({ session, dispatch }: { session: Session; dispatch: Dispatch }) {
  const { t } = useTranslation();
  const n = session.visibleCount;
  const set = (count: number) => dispatch({ type: 'setVisibleCount', count });
  return (
    <div className="flex items-center gap-4 border-b border-line pb-4">
      <span className="w-40 text-[15px]">{t('settings.channels')}</span>
      <div className="flex items-center gap-2">
        <button
          className="ghost-btn h-[30px] w-[34px]"
          disabled={n <= 1}
          onClick={() => set(n - 1)}
        >
          −
        </button>
        <span className="num w-7 text-center text-[17px]">{n}</span>
        <button
          className="ghost-btn h-[30px] w-[34px]"
          disabled={n >= 16}
          onClick={() => set(n + 1)}
        >
          +
        </button>
      </div>
      <span className="num text-[13px] tracking-[0.12em] text-mid">
        {GROUP_IDS.slice(0, n).join(' ')}
        <span className="text-off"> {GROUP_IDS.slice(n).join(' ')}</span>
      </span>
      <span className="ml-auto text-xs text-dim">{t('settings.channelsHint')}</span>
    </div>
  );
}

/** English / Română, stored in the session. */
function LanguagePicker({ session, dispatch }: { session: Session; dispatch: Dispatch }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-4 border-b border-line pb-4">
      <span className="w-40 text-[15px]">{t('settings.language')}</span>
      <Segmented
        className="w-64"
        options={LANGUAGES}
        value={session.language}
        onChange={(language) => dispatch({ type: 'setLanguage', language })}
      />
    </div>
  );
}

type ConnectProps = {
  found: TriggerInfo[];
  scanning: boolean;
  connectingTo: string | null;
  password: string;
  onPassword: (p: string) => void;
  onScan: () => void;
  onConnect: (name: string) => void;
  onClose: () => void;
};

export function ConnectDialog({
  found,
  scanning,
  connectingTo,
  password,
  onPassword,
  onScan,
  onConnect,
  onClose,
}: ConnectProps) {
  const { t } = useTranslation();
  return (
    <Overlay
      title={t('connect.title')}
      onClose={onClose}
      aside={
        <button
          className="ghost-btn h-[30px] px-3 text-[13px]"
          disabled={scanning}
          onClick={onScan}
        >
          {scanning ? t('common.searching') : t('common.searchAgain')}
        </button>
      }
    >
      <div className="max-w-xl">
        {found.length === 0 && !scanning && <p className="text-mid">{t('connect.empty')}</p>}
        {found.map((trigger) => (
          <button
            key={trigger.name}
            className="flex w-full items-center justify-between border-b border-line py-3 text-left hover:bg-hover"
            disabled={connectingTo !== null}
            onClick={() => onConnect(trigger.name)}
          >
            <span className="text-[15px]">{trigger.name}</span>
            <span className="text-mid">
              {connectingTo === trigger.name
                ? t('common.connecting')
                : trigger.rssi !== null
                  ? `${trigger.rssi} dBm`
                  : ''}
            </span>
          </button>
        ))}
        <label className="mt-6 flex items-center gap-3.5 text-[13px] text-mid">
          {t('connect.password')}
          <input
            value={password}
            onChange={(e) => onPassword(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="num h-[30px] w-28 rounded-ctl border border-line2 bg-bg px-2.5 text-fg outline-none focus:border-[#666]"
          />
          <span className="text-dim">{t('connect.passwordDefault')}</span>
        </label>
      </div>
    </Overlay>
  );
}
