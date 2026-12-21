import { BatteryIcon, BluetoothIcon, BoltIcon, CogIcon, MoonIcon } from './icons';

import { useTranslation } from '@amnar/i18n';
import type { LinkState } from '@amnar/react';

type Props = {
  link: LinkState;
  ready: boolean | null;
  standby: boolean;
  error: string | null;
  onBluetooth: () => void;
  onTest: () => void;
  onSettings: () => void;
};

const linkLabel = (l: LinkState, t: ReturnType<typeof useTranslation>['t']) => {
  switch (l.kind) {
    case 'connected':
      return l.name;
    case 'connecting':
      return `${l.name}…`;
    case 'scanning':
      return t('status.scanning');
    case 'idle':
      return t('status.notConnected');
    default: {
      const _exhaustive: never = l;
      return _exhaustive;
    }
  }
};

export function TopBar({ link, ready, standby, error, onBluetooth, onTest, onSettings }: Props) {
  const { t } = useTranslation();
  const connected = link.kind === 'connected';
  return (
    <div className="flex items-center justify-between border-b border-line px-[22px] py-3.5">
      <div className="flex items-center gap-2.5">
        <b className={`text-[15px] ${connected ? '' : 'font-normal text-mid'}`}>
          {linkLabel(link, t)}
        </b>
        <button
          className="ico"
          data-state={connected ? 'on' : 'off'}
          data-tip={
            connected
              ? t('status.connectedTip', {
                  noReply: link.authenticated ? '' : t('status.noPasswordReply'),
                })
              : t('status.notConnectedTip')
          }
          onClick={onBluetooth}
        >
          <BluetoothIcon />
        </button>
        {connected &&
          (standby ? (
            <span className="ico" data-state="on" data-tip={t('status.standbyTip')}>
              <MoonIcon />
            </span>
          ) : (
            // Some triggers (the tested GDBH) never send a recycle status: show the battery
            // only once one has arrived.
            ready !== null && (
              <span
                className="ico"
                data-state={ready ? 'on' : 'off'}
                data-tip={ready ? t('status.ready') : t('status.charging')}
              >
                <BatteryIcon size={18} />
              </span>
            )
          ))}
      </div>
      {error && <span className="mx-4 truncate text-xs text-mid">{error}</span>}
      <div className="flex items-center gap-3">
        <button
          className="inline-flex items-center gap-1.5 rounded-ctl bg-fg py-[7px] pr-3.5 pl-[11px] font-semibold text-black disabled:opacity-40"
          disabled={!connected}
          onClick={onTest}
        >
          <BoltIcon />
          {t('common.test')}
        </button>
        <button
          className="flex h-8 w-8 items-center justify-center rounded-ctl text-mid hover:bg-[#141414] hover:text-fg"
          title={t('common.settings')}
          onClick={onSettings}
        >
          <CogIcon size={20} />
        </button>
      </div>
    </div>
  );
}
