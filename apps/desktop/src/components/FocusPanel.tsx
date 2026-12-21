import { useTranslation } from '@amnar/i18n';
import { useRef, useState } from 'react';
import {
  actionForLevel,
  bigValue,
  editText,
  energy,
  findModel,
  fraction,
  GROUP_IDS,
  LAMP_CYCLE,
  levelOf,
  linkOf,
  sameLamp,
  type Group,
  type Lamp,
  type Session,
} from '@amnar/core';
import { EditField, ScrubValue, Segmented } from './controls';
import { commitValue, GroupIcons, MODE_OPTIONS } from './Strips';
import { isEditing, type Dispatch, type Editing } from './view';

const LAMP_LABELS = ['Off', 'PROP', '25%', '100%'] as const;
const lampKey = (l: Lamp) => String(LAMP_CYCLE.findIndex((c) => sameLamp(c, l)));

type Props = {
  g: Group;
  session: Session;
  editing: Editing;
  setEditing: (e: Editing) => void;
  dispatch: Dispatch;
  onOpenStudio: () => void;
  help: boolean;
  setHelp: (open: boolean) => void;
};

/** Selected group, large, with everything else about it underneath. */
export function FocusPanel({
  g,
  session,
  editing,
  setEditing,
  dispatch,
  onOpenStudio,
  help,
  setHelp,
}: Props) {
  const { t } = useTranslation();
  const [menu, setMenu] = useState(false);
  const ruler = useRef<HTMLDivElement>(null);
  const model = findModel(g.model);
  const ws = energy(g);
  const link = linkOf(session, g.id);

  const setFromRuler = (clientX: number) => {
    const r = ruler.current?.getBoundingClientRect();
    if (r && g.mode !== 'off')
      dispatch(actionForLevel(g, Math.min(1, Math.max(0, (clientX - r.left) / r.width))));
  };

  return (
    <div className="relative flex min-w-0 flex-1 flex-col px-[26px] py-[22px]">
      <div className="flex items-center justify-between text-[13px] text-mid">
        <span>
          {t('common.group', { id: g.id })}
          {g.name && ` · ${g.name.toUpperCase()}`}
        </span>
        <span className="flex items-center gap-3.5">
          <GroupIcons g={g} session={session} dispatch={dispatch} size={20} />
          <button
            className={`h-[22px] w-[22px] rounded-full border text-xs ${help ? 'border-[#666] text-fg' : 'border-line2 text-mid'}`}
            title={t('keyboard.title')}
            onClick={() => setHelp(!help)}
          >
            ?
          </button>
        </span>
      </div>

      <ScrubValue
        className={`-ml-1.5 mt-3.5 mb-1 self-start px-1.5 text-[120px] leading-none font-extralight ${g.mode === 'ttl' ? 'text-ttl' : ''}`}
        text={bigValue(g)}
        {...(g.mode === 'off'
          ? {}
          : { onScrub: (steps: number) => dispatch({ type: 'nudge', id: g.id, tenths: steps }) })}
        editing={isEditing(editing, 'value', 'focus', g.id)}
        onEditingChange={(on) =>
          setEditing(on ? { field: 'value', place: 'focus', id: g.id } : null)
        }
        editText={editText(g)}
        onCommit={(text) => commitValue(g, text, dispatch)}
      />
      <div className="num text-[22px] text-mid">
        {g.mode === 'manual' && (
          <>
            {fraction(g.power)}
            {ws !== null && <span className="text-base text-dim"> (≈ {ws} Ws)</span>}
          </>
        )}
        {g.mode === 'ttl' && t('group.ttlCompensation')}
        {g.mode === 'off' && t('group.offLast', { power: fraction(g.power) })}
      </div>

      <div className="mt-6 mb-1.5 flex justify-between text-[11px] text-dim">
        {(g.mode === 'ttl'
          ? ['−3', '−2', '−1', '0', '+1', '+2', '+3']
          : ['1/256', '1/64', '1/16', '1/4', '1/1']
        ).map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      <div
        ref={ruler}
        className="relative h-[30px] cursor-ew-resize touch-none border-b border-[#333]"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setFromRuler(e.clientX);
        }}
        onPointerMove={(e) =>
          e.currentTarget.hasPointerCapture(e.pointerId) && setFromRuler(e.clientX)
        }
      >
        {Array.from({ length: 9 }, (_, i) => (
          <i
            key={i}
            className="absolute bottom-0 w-px bg-[#333]"
            style={{ left: `${i * 12.5}%`, height: i % 2 ? 8 : 14 }}
          />
        ))}
        {g.mode !== 'off' && (
          <b
            className="absolute -bottom-[5px] h-[38px] w-0.5 -translate-x-px bg-fg"
            style={{ left: `${levelOf(g) * 100}%` }}
          />
        )}
      </div>

      <div className="mt-auto grid grid-cols-[64px_1fr] items-center gap-x-3.5 gap-y-2 text-[13px]">
        <Label>{t('common.name')}</Label>
        {isEditing(editing, 'name', 'focus', g.id) ? (
          <EditField
            initial={g.name}
            className="h-[30px] w-full px-2.5 text-[13px]"
            placeholder={t('group.nameExamples')}
            onDone={(v) => {
              if (v !== null) dispatch({ type: 'rename', id: g.id, name: v });
              setEditing(null);
            }}
          />
        ) : (
          <button
            className="field"
            onClick={() => setEditing({ field: 'name', place: 'focus', id: g.id })}
          >
            {g.name || <span className="text-dim">{t('group.addName')}</span>}
          </button>
        )}

        <Label>{t('common.head')}</Label>
        <div className="relative">
          <button className={`field ${menu ? 'border-[#666]' : ''}`} onClick={() => setMenu(!menu)}>
            <span>
              {model ? (
                <>
                  {model.name}{' '}
                  <span className="text-dim">
                    · {model.ws ? `${model.ws} Ws · ` : ''}
                    {t('common.min', { power: fraction(model.floor) })}
                  </span>
                </>
              ) : (
                <span className="text-dim">{t('common.unknown')}</span>
              )}
            </span>
            <span className="text-dim">▾</span>
          </button>
          {menu && (
            <div className="absolute right-0 bottom-[calc(100%+4px)] left-0 z-10 rounded-lg border border-[#333] bg-[#0b0b0b] p-1 shadow-[0_10px_30px_rgba(0,0,0,.6)]">
              {session.studio
                .map((id) => findModel(id))
                .map(
                  (m) =>
                    m && (
                      <MenuItem
                        key={m.id}
                        active={g.model === m.id}
                        onClick={() => {
                          dispatch({ type: 'setModel', id: g.id, model: m.id });
                          setMenu(false);
                        }}
                        label={m.name}
                        detail={`${m.ws ? `${m.ws} Ws · ` : ''}${t('common.min', { power: fraction(m.floor) })}`}
                      />
                    ),
                )}
              <MenuItem
                active={g.model === null}
                onClick={() => {
                  dispatch({ type: 'setModel', id: g.id, model: null });
                  setMenu(false);
                }}
                label={t('common.unknown')}
                detail={t('common.min', { power: '1/256' })}
              />
              <div className="mx-0.5 my-1 h-px bg-line2" />
              <MenuItem
                active={false}
                onClick={() => {
                  setMenu(false);
                  onOpenStudio();
                }}
                label={t('group.studioLights')}
                detail={String(session.studio.length)}
              />
            </div>
          )}
        </div>

        <Label>{t('common.mode')}</Label>
        <Segmented
          options={MODE_OPTIONS}
          value={g.mode}
          onChange={(mode) => dispatch({ type: 'setMode', id: g.id, mode })}
        />

        <Label>{t('common.lamp')}</Label>
        <Segmented
          options={LAMP_LABELS.map((label, i) => ({
            value: String(i),
            label: label === 'Off' ? t('common.off') : label,
          }))}
          value={lampKey(g.lamp)}
          onChange={(v) =>
            dispatch({ type: 'setLamp', id: g.id, lamp: LAMP_CYCLE[Number(v)] ?? { kind: 'off' } })
          }
        />

        <Label>{t('common.link')}</Label>
        <div className="flex flex-wrap gap-[5px]">
          {GROUP_IDS.slice(0, session.visibleCount)
            .filter((id) => {
              if (id === g.id) return false;
              const other = session.groups.find((x) => x.id === id);
              return other?.mode !== 'off' || (link?.includes(id) ?? false);
            })
            .map((id) => {
              const on = link?.includes(id) ?? false;
              return (
                <button
                  key={id}
                  className={`h-[26px] w-[30px] rounded-[5px] border text-xs ${on ? 'border-fg bg-fg font-semibold text-black' : 'border-line2 text-mid'}`}
                  onClick={() => dispatch({ type: 'toggleLink', a: g.id, b: id })}
                >
                  {id}
                </button>
              );
            })}
        </div>
      </div>

      {help && <Help onClose={() => setHelp(false)} />}
    </div>
  );
}

const Label = ({ children }: { children: string }) => (
  <span className="text-[11px] tracking-[0.06em] text-dim uppercase">{children}</span>
);

function MenuItem({
  active,
  onClick,
  label,
  detail,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  detail: string;
}) {
  return (
    <button
      className={`flex w-full justify-between rounded-[5px] px-2.5 py-[7px] text-[13px] ${active ? 'bg-fg text-black' : 'hover:bg-[#1a1a1a]'}`}
      onClick={onClick}
    >
      <span>{label}</span>
      <span className={active ? 'text-[#555]' : 'text-dim'}>{detail}</span>
    </button>
  );
}

const KEYS = [
  ['A-F 0-9', 'select'],
  ['↑ ↓', 'step'],
  ['⌘ ↑ ↓', 'all'],
  ['M T O', 'mode'],
  ['L', 'lamp'],
  ['S', 'beep'],
  ['Enter', 'type'],
  ['N', 'name'],
  ['K', 'link'],
  ['Space', 'test'],
  ['?', 'help'],
] as const;

function Help({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="absolute inset-x-[18px] top-[52px] bottom-[18px] flex flex-col gap-3 rounded-lg border border-line2 bg-[#0a0a0a] px-[18px] py-4">
      <div className="flex justify-between text-xs tracking-[0.06em] text-mid uppercase">
        <span>{t('keyboard.title')}</span>
        <button className="text-lg leading-none" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5 text-xs text-mid">
        {KEYS.map(([k, v]) => (
          <div key={k} className="contents">
            <kbd>{k}</kbd>
            <span>{t(`keyboard.${v}`)}</span>
          </div>
        ))}
      </div>
      <div className="mt-auto text-xs text-dim">{t('keyboard.mouse')}</div>
    </div>
  );
}
