import { useTranslation } from '@amnar/i18n';
import { brightest, stopScale, visibleGroups } from '@amnar/core';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeArea } from '../components/SafeArea';
import { StepButtons, TestButton } from '../components/controls';
import { GroupRow } from '../components/GroupRow';
import { BeepIcon, LampIcon } from '../components/icons';
import { color, tabular } from '../components/theme';
import { TopBar } from '../components/TopBar';
import { useAmnar } from '../state/AmnarProvider';

/** The one screen: every group as a row, ALL and Test at the thumb. */
export default function Groups() {
  const { t } = useTranslation();
  const { session, dispatch, link, testFire, selected } = useAmnar();
  const top = brightest(session);

  return (
    <SafeArea edges={['top', 'bottom']} className="flex-1 bg-bg">
      <TopBar />
      <ScrollView className="flex-1">
        {visibleGroups(session).map((g) => (
          <GroupRow key={g.id} g={g} selected={g.id === selected} />
        ))}
      </ScrollView>

      <View className="gap-3 border-t border-line px-[18px] pt-3 pb-2">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.push('/all')} hitSlop={8}>
            <Text className="text-[11px] tracking-widest text-mid">{t('common.all')}</Text>
            <Text style={tabular} className="text-[22px] font-light text-fg">
              {top === null ? '--' : stopScale(top)}
            </Text>
          </Pressable>
          <View className="flex-1">
            <StepButtons height={36} onStep={(tenths) => dispatch({ type: 'shiftAll', tenths })} />
          </View>
          <Pressable
            hitSlop={8}
            onPress={() => dispatch({ type: 'setMaster', patch: { lamp: !session.master.lamp } })}
          >
            <LampIcon size={20} color={session.master.lamp ? color.fg : color.dim} />
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() => dispatch({ type: 'setMaster', patch: { beep: !session.master.beep } })}
          >
            <BeepIcon size={20} color={session.master.beep ? color.fg : color.dim} />
          </Pressable>
        </View>
        <TestButton onPress={testFire} disabled={link.kind !== 'connected'} />
      </View>
    </SafeArea>
  );
}
