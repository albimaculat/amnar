import { useTranslation } from '@amnar/i18n';
import {
  bigValue,
  energy,
  findModel,
  floorOf,
  fraction,
  GROUP_IDS,
  GroupIdSchema,
  visibleGroups,
  groupOf,
  linkOf,
  power,
  type Group,
} from '@amnar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeArea } from '../../components/SafeArea';
import { GroupIcons, Segmented, StepButtons, TestButton } from '../../components/controls';
import { Dial } from '../../components/Dial';
import { LinkIcon } from '../../components/icons';
import { color, tabular } from '../../components/theme';
import { useAmnar } from '../../state/AmnarProvider';

const MODES = [
  { value: 'manual', label: 'M' },
  { value: 'ttl', label: 'TTL' },
  { value: 'off', label: 'OFF' },
] as const;

/** Group detail, shown as a form sheet over the list. Swipe the card sideways for the neighbouring group. */
export default function GroupSheet() {
  const params = useLocalSearchParams<{ id: string }>();
  const parsed = GroupIdSchema.safeParse(params.id);
  const { t } = useTranslation();
  const { session, dispatch, link, testFire, setSelected } = useAmnar();
  const [editingName, setEditingName] = useState(false);
  const [linking, setLinking] = useState(false);
  const id = parsed.success ? parsed.data : 'A';
  const g = groupOf(session, id);
  const groupLink = linkOf(session, id);

  useEffect(() => setSelected(id), [id, setSelected]);

  const swipe = useCardSwipe(id, session.visibleCount);

  return (
    <SafeArea edges={['bottom']} className="px-5 pt-4 pb-2">
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View style={swipe.style} className="gap-3">
          <View className="flex-row items-center">
            <Text
              className={`w-[60px] text-[34px] font-semibold leading-none ${g.mode === 'off' ? 'text-off' : 'text-fg'}`}
            >
              {id}
            </Text>
            {editingName ? (
              <TextInput
                autoFocus
                defaultValue={g.name}
                placeholder={t('group.nameExamples')}
                placeholderTextColor={color.dim}
                textAlign="center"
                onEndEditing={(e) => {
                  dispatch({ type: 'rename', id, name: e.nativeEvent.text });
                  setEditingName(false);
                }}
                className="flex-1 border-b border-fg py-0.5 text-[17px] text-fg"
              />
            ) : (
              // Tap the middle to name the group; empty when it has no name.
              <Pressable
                onPress={() => setEditingName(true)}
                className="h-10 flex-1 justify-center"
              >
                <Text numberOfLines={1} className="text-center text-[17px] text-mid">
                  {g.name}
                </Text>
              </Pressable>
            )}
            <View className="w-[88px] items-end">
              <GroupIcons g={g} session={session} dispatch={dispatch} size={26} />
            </View>
          </View>

          <BigValue g={g} />

          <GroupDial g={g} />

          <StepButtons onStep={(tenths) => dispatch({ type: 'nudge', id, tenths })} />

          <View className="flex-row items-center gap-2">
            <View className="flex-[1.3] flex-row">
              <Segmented
                options={MODES}
                value={g.mode}
                onChange={(mode) => dispatch({ type: 'setMode', id, mode })}
              />
            </View>
            <Pressable
              onPress={() => router.push({ pathname: '/model/[id]', params: { id } })}
              className="h-9 flex-1 items-center justify-center rounded-lg border border-line2"
            >
              <Text numberOfLines={1} className="text-[13px] text-mid">
                {findModel(g.model)?.name ?? t('common.head')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setLinking(!linking)}
              className={`h-9 flex-1 flex-row items-center justify-center gap-1 rounded-lg border ${linking ? 'border-fg' : 'border-line2'}`}
            >
              <LinkIcon size={13} color={groupLink ? color.fg : color.mid} />
              <Text className={`text-[13px] ${groupLink ? 'text-fg' : 'text-mid'}`}>
                {t('common.link')}
              </Text>
            </Pressable>
          </View>

          {linking && (
            <View className="flex-row flex-wrap gap-1.5">
              {visibleGroups(session)
                .filter(
                  (x) => x.id !== id && (x.mode !== 'off' || (groupLink?.includes(x.id) ?? false)),
                )
                .map((x) => {
                  const on = groupLink?.includes(x.id) ?? false;
                  return (
                    <Pressable
                      key={x.id}
                      onPress={() => dispatch({ type: 'toggleLink', a: id, b: x.id })}
                      className={`h-[30px] w-[38px] items-center justify-center rounded-md border ${on ? 'border-fg bg-fg' : 'border-line2'}`}
                    >
                      <Text
                        className={`text-[13px] ${on ? 'font-semibold text-black' : 'text-mid'}`}
                      >
                        {x.id}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          )}

          <View className="flex-row justify-center gap-1.5">
            {GROUP_IDS.slice(0, session.visibleCount).map((x) => (
              <View
                key={x}
                className={`h-1.5 w-1.5 rounded-full ${x === id ? 'bg-fg' : 'bg-[#333]'}`}
              />
            ))}
          </View>
        </Animated.View>
      </GestureDetector>

      <View className="mt-4">
        <TestButton onPress={testFire} disabled={link.kind !== 'connected'} />
      </View>
    </SafeArea>
  );
}

/** The huge number. Sideways drags on it belong to the card swipe; the dial does fine steps. */
function BigValue({ g }: { g: Group }) {
  const { t } = useTranslation();
  const ws = energy(g);
  return (
    <View className="items-center">
      <Text
        style={tabular}
        className={`text-[150px] font-extralight leading-[150px] ${g.mode === 'ttl' ? 'text-ttl' : 'text-fg'}`}
      >
        {bigValue(g)}
      </Text>
      <Text style={tabular} className="text-[22px] text-mid">
        {g.mode === 'manual' && fraction(g.power)}
        {g.mode === 'manual' && ws !== null && (
          <Text className="text-base text-dim"> (≈ {ws} Ws)</Text>
        )}
        {g.mode === 'ttl' && t('group.ttlCompensation')}
        {g.mode === 'off' && t('group.offLast', { power: fraction(g.power) })}
      </Text>
    </View>
  );
}

/** Lens-ring dial in the group's own units: stops of power, or TTL compensation. */
function GroupDial({ g }: { g: Group }) {
  const { dispatch } = useAmnar();
  if (g.mode === 'off') return <View style={{ height: 74 }} className="border-y border-line" />;
  if (g.mode === 'ttl') {
    return (
      <Dial
        value={g.ttl}
        min={-30}
        max={30}
        label={(t) => (t > 0 ? `+${t / 10}` : `${t / 10}`)}
        onStep={(tenths) => dispatch({ type: 'nudge', id: g.id, tenths })}
      />
    );
  }
  return (
    <Dial
      value={-g.power}
      min={-floorOf(g.model)}
      max={0}
      label={(t) => fraction(power(-t))}
      onStep={(tenths) => dispatch({ type: 'nudge', id: g.id, tenths })}
    />
  );
}

/**
 * Card follows the finger sideways; past a third of the width (or on a quick flick) it slides
 * out and the neighbouring group slides in from the other side. Rubber-bands at A and 9.
 * The dial inside activates sooner, so drags that start on it still turn the dial.
 */
function useCardSwipe(id: (typeof GROUP_IDS)[number], count: number) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const incoming = useRef(0);
  const index = GROUP_IDS.indexOf(id);

  // A new group arrived: start it just off-screen on the side it came from, then slide in.
  useEffect(() => {
    if (incoming.current === 0) return;
    x.value = incoming.current * width;
    x.value = withTiming(0, { duration: 180 });
    incoming.current = 0;
  }, [id, width, x]);

  const goTo = (delta: number) => {
    const next = index + delta < count ? GROUP_IDS[index + delta] : undefined;
    if (!next) return;
    incoming.current = delta;
    router.setParams({ id: next });
  };

  const hasPrev = index > 0;
  const hasNext = index < count - 1;
  const gesture = Gesture.Pan()
    .activeOffsetX([-18, 18])
    .failOffsetY([-16, 16])
    .onUpdate((e) => {
      const blocked = (e.translationX > 0 && !hasPrev) || (e.translationX < 0 && !hasNext);
      x.value = blocked ? e.translationX * 0.25 : e.translationX;
    })
    .onEnd((e) => {
      const dir =
        e.translationX < -width / 3 || e.velocityX < -600
          ? 1
          : e.translationX > width / 3 || e.velocityX > 600
            ? -1
            : 0;
      if ((dir === 1 && hasNext) || (dir === -1 && hasPrev)) {
        x.value = withTiming(-dir * width, { duration: 160 }, () => scheduleOnRN(goTo, dir));
      } else {
        x.value = withSpring(0, { damping: 18, stiffness: 220 });
      }
    });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return { gesture, style };
}
