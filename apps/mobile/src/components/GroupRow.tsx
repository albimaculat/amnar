import { bigValue, findModel, fraction, levelOf, linkBadge, type Group } from '@amnar/core';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useAmnar } from '../state/AmnarProvider';
import { GroupIcons, PowerLine } from './controls';
import { HorizontalSteps } from './gestures';
import { LinkIcon } from './icons';
import { tabular } from './theme';

/** One group in the main list. Tap opens the detail sheet; drag sideways anywhere on the row for ±0.1 steps. */
export function GroupRow({ g, selected }: { g: Group; selected: boolean }) {
  const { session, dispatch } = useAmnar();
  const link = linkBadge(session, g.id);
  const model = findModel(g.model);
  const off = g.mode === 'off';
  const nudge = (tenths: number) => dispatch({ type: 'nudge', id: g.id, tenths });

  return (
    <HorizontalSteps enabled={!off} onStep={nudge}>
      <Pressable
        onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}
        className={`border-b border-line pt-3 pr-3.5 pl-[18px] ${selected ? 'bg-raised' : ''}`}
      >
        <View className="flex-row items-center">
          <View className="w-[84px] gap-0.5">
            <Text
              className={`text-[26px] font-semibold leading-none ${off ? 'text-off' : 'text-fg'}`}
            >
              {g.id}
            </Text>
            {(link || g.name) && (
              <View className="flex-row items-center gap-1">
                {link && (
                  <>
                    <LinkIcon size={11} />
                    <Text className="text-[11px] text-mid">{link.number}</Text>
                  </>
                )}
                {g.name !== '' && (
                  <Text className="text-[11px] text-mid" numberOfLines={1}>
                    {g.name}
                  </Text>
                )}
              </View>
            )}
            {model && (
              <Text className="text-[11px] text-dim" numberOfLines={1}>
                {model.name}
              </Text>
            )}
          </View>

          <View className="flex-1">
            <Text
              style={tabular}
              className={`self-start text-[40px] font-extralight leading-[44px] ${g.mode === 'ttl' ? 'text-ttl' : off ? 'text-off' : 'text-fg'}`}
            >
              {bigValue(g)}
            </Text>
            <View className="flex-row items-center gap-2.5">
              <Text style={tabular} className="text-[13px] text-mid">
                {g.mode === 'ttl' ? 'TTL' : fraction(g.power)}
              </Text>
              <GroupIcons g={g} session={session} dispatch={dispatch} size={20} />
            </View>
          </View>

          <View className="flex-row gap-1.5">
            {(['−', '+'] as const).map((sign) => (
              <Pressable
                key={sign}
                disabled={off}
                onPress={() => dispatch({ type: 'stepThird', id: g.id, up: sign === '+' })}
                className="h-9 w-11 items-center justify-center rounded-lg border border-line2 active:bg-raised"
              >
                <Text className="text-lg text-mid">{sign}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View className="mt-2.5">
          <PowerLine level={levelOf(g)} mode={g.mode} />
        </View>
      </Pressable>
    </HorizontalSteps>
  );
}
