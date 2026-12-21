import { useTranslation } from '@amnar/i18n';
import { iconState, type Action, type Group, type Session } from '@amnar/core';
import { Pressable, Text, View } from 'react-native';
import { BoltIcon, LampIcon } from './icons';
import { color, iconColor } from './theme';

/** Equal-width segmented control. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View className="flex-1 flex-row overflow-hidden rounded-lg border border-line2">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            className={`flex-1 items-center justify-center py-2 ${on ? 'bg-fg' : ''} ${i ? 'border-l border-line2' : ''}`}
          >
            <Text className={`text-[13px] ${on ? 'font-semibold text-black' : 'text-mid'}`}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** −1 −.3 +.3 +1 in tenths of a stop. */
export const STEPS = [
  ['−1', -10],
  ['−.3', -3],
  ['+.3', 3],
  ['+1', 10],
] as const;

export function StepButtons({
  onStep,
  height = 46,
}: {
  onStep: (tenths: number) => void;
  height?: number;
}) {
  return (
    <View className="flex-row gap-2">
      {STEPS.map(([label, tenths]) => (
        <Pressable
          key={label}
          onPress={() => onStep(tenths)}
          style={{ height }}
          className="flex-1 items-center justify-center rounded-lg border border-line2 active:bg-raised"
        >
          <Text className="text-[15px] text-mid">{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function TestButton({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`h-[52px] flex-row items-center justify-center gap-2 rounded-xl bg-fg active:opacity-80 ${disabled ? 'opacity-40' : ''}`}
    >
      <BoltIcon />
      <Text className="text-[17px] font-semibold text-black">{t('common.test')}</Text>
    </Pressable>
  );
}

/** Modeling-lamp toggle for one group (cycles Off / PROP / 25% / 100%), with a 44 pt target.
 *  Beep has no per-group control: the hardware only honours the trigger-wide switch. */
export function GroupIcons({
  g,
  session,
  dispatch,
  size = 20,
}: {
  g: Group;
  session: Session;
  dispatch: (a: Action) => void;
  size?: number;
}) {
  return (
    <View className="-my-2 flex-row">
      <Pressable
        hitSlop={6}
        className="p-2.5 active:opacity-60"
        onPress={() => dispatch({ type: 'cycleLamp', id: g.id })}
      >
        <LampIcon
          size={size}
          color={iconColor(iconState(g.lamp.kind !== 'off', session.master.lamp))}
        />
      </Pressable>
    </View>
  );
}

/** Thin bar showing power on the 1/256 .. 1/1 scale (green for TTL, gray when off). */
export function PowerLine({ level, mode }: { level: number; mode: Group['mode'] }) {
  const fill = mode === 'ttl' ? color.ttl : mode === 'off' ? '#333' : color.fg;
  return (
    <View className="h-[2px] bg-[#1d1d1d]">
      <View
        style={{ width: `${Math.max(0, Math.min(1, level)) * 100}%`, backgroundColor: fill }}
        className="h-full"
      />
    </View>
  );
}
