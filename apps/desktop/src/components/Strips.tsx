import {
  actionForLevel,
  belowFloor,
  bigValue,
  brightest,
  editText,
  floorOf,
  fraction,
  iconState,
  levelOf,
  linkBadge,
  parsePower,
  parseTtl,
  SCALE_FLOOR,
  stopScale,
  type Group,
  type Session,
} from '@amnar/core';
import { useTranslation } from '@amnar/i18n';
import { EditField, Fader, ScrubValue, Segmented, Tick } from './controls';
import { BeepIcon, LampIcon, LinkIcon } from './icons';
import { isEditing, type Dispatch, type Editing } from './view';

const MANUAL_TICKS = (
  <>
    <Tick at={1}>1/1</Tick>
    <Tick at={0.625}>1/8</Tick>
    <Tick at={0.25}>1/64</Tick>
    <Tick at={0}>1/256</Tick>
  </>
);
const TTL_TICKS = (
  <>
    <Tick at={1}>+3</Tick>
    <Tick at={0.5}>0</Tick>
    <Tick at={0}>−3</Tick>
  </>
);

export const MODE_OPTIONS = [
  { value: 'manual', label: 'M' },
  { value: 'ttl', label: 'TTL' },
  { value: 'off', label: 'OFF' },
] as const;

/** Applies typed text to the group's current mode; ignores what doesn't parse. */
export function commitValue(g: Group, text: string, dispatch: Dispatch) {
  if (g.mode === 'ttl') {
    const t = parseTtl(text);
    if (t !== null) dispatch({ type: 'setTtl', id: g.id, ttl: t });
  } else {
    const p = parsePower(text, floorOf(g.model));
    if (p !== null) dispatch({ type: 'setPower', id: g.id, power: p });
  }
}

export function GroupIcons({
  g,
  session,
  dispatch,
  size = 16,
}: {
  g: Group;
  session: Session;
  dispatch: Dispatch;
  size?: number;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex gap-2">
      <button
        className="ico"
        data-state={iconState(g.lamp.kind !== 'off', session.master.lamp)}
        title={t('group.lampTitle')}
        onClick={(e) => {
          e.stopPropagation();
          dispatch({ type: 'cycleLamp', id: g.id });
        }}
      >
        <LampIcon size={size} />
      </button>
    </span>
  );
}

type GroupStripProps = {
  g: Group;
  session: Session;
  selected: boolean;
  editing: Editing;
  setEditing: (e: Editing) => void;
  onSelect: () => void;
  dispatch: Dispatch;
};

export function GroupStrip({
  g,
  session,
  selected,
  editing,
  setEditing,
  onSelect,
  dispatch,
}: GroupStripProps) {
  const { t } = useTranslation();
  const link = linkBadge(session, g.id);
  const off = g.mode === 'off';
  return (
    <div
      data-group={g.id}
      onPointerDown={onSelect}
      className={`flex w-[130px] flex-none flex-col items-center border-r border-line pt-[18px] pb-3.5 ${
        selected ? 'bg-raised shadow-[inset_0_2px_0_#fff]' : ''
      }`}
    >
      <div className="flex h-6 w-full items-center justify-between px-3.5">
        <span className="flex items-center gap-1.5">
          <span className={`text-[22px] font-semibold ${off ? 'text-off' : ''}`}>{g.id}</span>
          {link && (
            <span
              className="flex items-center gap-0.5 text-[11px] text-mid"
              data-tip={t('group.linkedWith', { groups: link.partners.join(', ') })}
            >
              <LinkIcon size={13} />
              {link.number}
            </span>
          )}
        </span>
        <GroupIcons g={g} session={session} dispatch={dispatch} />
      </div>

      <div className="flex h-4 items-center text-[11px] tracking-wide text-mid">
        {isEditing(editing, 'name', 'strip', g.id) ? (
          <EditField
            initial={g.name}
            className="w-24 text-center text-[11px]"
            onDone={(v) => {
              if (v !== null) dispatch({ type: 'rename', id: g.id, name: v });
              setEditing(null);
            }}
          />
        ) : (
          <button
            className="min-w-10 cursor-text rounded px-1 hover:bg-hover hover:text-fg"
            onClick={() => setEditing({ field: 'name', place: 'strip', id: g.id })}
          >
            {g.name || (
              <span className={selected ? 'text-dim' : 'opacity-0'}>
                {t('group.namePlaceholder')}
              </span>
            )}
          </button>
        )}
      </div>

      <ScrubValue
        className={`mt-2 px-1 text-[38px] leading-[1.1] font-extralight ${g.mode === 'ttl' ? 'text-ttl' : off ? 'text-off' : ''}`}
        text={bigValue(g)}
        {...(off
          ? {}
          : { onScrub: (steps: number) => dispatch({ type: 'nudge', id: g.id, tenths: steps }) })}
        editing={isEditing(editing, 'value', 'strip', g.id)}
        onEditingChange={(on) =>
          setEditing(on ? { field: 'value', place: 'strip', id: g.id } : null)
        }
        editText={editText(g)}
        onCommit={(t) => commitValue(g, t, dispatch)}
      />
      <div className="num h-[18px] text-[13px] text-mid">
        {g.mode === 'ttl' ? 'TTL' : fraction(g.power)}
      </div>

      <Fader
        className="my-4 flex-1"
        level={levelOf(g)}
        muted={off}
        below={g.mode === 'manual' ? belowFloor(g) : 0}
        {...(g.mode === 'ttl' ? { color: 'var(--color-ttl)' } : {})}
        ticks={g.mode === 'ttl' ? TTL_TICKS : MANUAL_TICKS}
        onLevel={(level) => dispatch(actionForLevel(g, level))}
      />

      <Segmented
        options={MODE_OPTIONS}
        value={g.mode}
        onChange={(mode) => dispatch({ type: 'setMode', id: g.id, mode })}
      />
    </div>
  );
}

export function MasterStrip({ session, dispatch }: { session: Session; dispatch: Dispatch }) {
  const { t } = useTranslation();
  const top = brightest(session);
  const { master } = session;
  return (
    <div className="flex w-[110px] flex-none flex-col items-center border-r border-line pt-[18px] pb-3.5">
      <div className="flex h-6 w-full items-center justify-between px-2.5">
        <span className="text-[11px] tracking-[0.08em] text-mid">{t('common.all')}</span>
        <span className="flex gap-2">
          <button
            className="ico"
            data-state={master.lamp ? 'on' : 'off'}
            title={t('master.lampTitle')}
            onClick={() => dispatch({ type: 'setMaster', patch: { lamp: !master.lamp } })}
          >
            <LampIcon />
          </button>
          <button
            className="ico"
            data-state={master.beep ? 'on' : 'off'}
            title={t('master.beepTitle')}
            onClick={() => dispatch({ type: 'setMaster', patch: { beep: !master.beep } })}
          >
            <BeepIcon />
          </button>
        </span>
      </div>
      <div className="h-4" />
      <div className="num mt-2 text-[38px] leading-[1.1] font-extralight">
        {top === null ? '--' : stopScale(top)}
      </div>
      <div className="h-[18px] text-[13px] text-mid">{t('common.brightest')}</div>

      <Fader
        className="mt-4 mb-1.5 flex-1"
        color="#8a8a8a"
        level={top === null ? null : (SCALE_FLOOR - top) / SCALE_FLOOR}
        title={t('master.faderTitle')}
        onLevel={(level) =>
          dispatch({ type: 'setBrightest', power: SCALE_FLOOR - level * SCALE_FLOOR })
        }
      />

      <div className="grid grid-cols-2 gap-[5px]">
        {(
          [
            ['−.3', -3],
            ['+.3', 3],
            ['−1', -10],
            ['+1', 10],
          ] as const
        ).map(([label, tenths]) => (
          <button
            key={label}
            className="ghost-btn h-7 w-10 text-[11px]"
            onClick={() => dispatch({ type: 'shiftAll', tenths })}
          >
            {label}
          </button>
        ))}
      </div>
      <button
        className={`mt-2.5 h-7 w-[85px] rounded-ctl border text-xs ${
          master.standby ? 'border-fg bg-fg font-semibold text-black' : 'border-line2 text-mid'
        }`}
        onClick={() => dispatch({ type: 'setMaster', patch: { standby: !master.standby } })}
      >
        {t('common.standby')}
      </button>
    </div>
  );
}
