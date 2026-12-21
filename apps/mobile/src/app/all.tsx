import { useTranslation } from '@amnar/i18n';
import { brightest, fraction, power, stopScale } from '@amnar/core';
import { Pressable, Text, View } from 'react-native';
import { SafeArea } from '../components/SafeArea';
import { StepButtons, TestButton } from '../components/controls';
import { Dial } from '../components/Dial';
import { BeepIcon, LampIcon, MoonIcon } from '../components/icons';
import { color, tabular } from '../components/theme';
import { useAmnar } from '../state/AmnarProvider';

/** ALL: moves every group by the same amount, keeping their ratio, plus the master switches. */
export default function AllSheet() {
  const { t } = useTranslation();
  const { session, dispatch, link, testFire } = useAmnar();
  const top = brightest(session);
  const { master } = session;
  const toggle = (patch: Partial<typeof master>) => dispatch({ type: 'setMaster', patch });

  return (
    <SafeArea edges={['bottom']} className="gap-3 px-5 pt-4 pb-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-[13px] tracking-wide text-mid">{t('master.heading')}</Text>
        <View className="flex-row gap-4">
          <Pressable hitSlop={8} onPress={() => toggle({ lamp: !master.lamp })}>
            <LampIcon size={20} color={master.lamp ? color.fg : color.dim} />
          </Pressable>
          <Pressable hitSlop={8} onPress={() => toggle({ beep: !master.beep })}>
            <BeepIcon size={20} color={master.beep ? color.fg : color.dim} />
          </Pressable>
          <Pressable hitSlop={8} onPress={() => toggle({ standby: !master.standby })}>
            <MoonIcon size={20} color={master.standby ? color.fg : color.dim} />
          </Pressable>
        </View>
      </View>

      <Text
        style={tabular}
        className="text-center text-[110px] font-extralight leading-[112px] text-fg"
      >
        {top === null ? '--' : stopScale(top)}
      </Text>

      {top !== null && (
        <Dial
          value={-top}
          min={-80}
          max={0}
          height={60}
          label={(t) => fraction(power(-t))}
          onStep={(tenths) => dispatch({ type: 'shiftAll', tenths })}
        />
      )}

      <StepButtons onStep={(tenths) => dispatch({ type: 'shiftAll', tenths })} />
      <Text className="text-xs text-mid">
        {t('master.hint')}
        {master.standby ? t('master.standbyOn') : ''}
      </Text>

      <View className="mt-1">
        <TestButton onPress={testFire} disabled={link.kind !== 'connected'} />
      </View>
    </SafeArea>
  );
}
