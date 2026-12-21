import { useTranslation } from '@amnar/i18n';
import { findModel, fraction, GroupIdSchema, groupOf, type FlashModelId } from '@amnar/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Text } from 'react-native';
import { useAmnar } from '../../state/AmnarProvider';

/** Head picker for one group: only the lights in the studio, plus Unknown. */
export default function ModelSheet() {
  const params = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { session, dispatch } = useAmnar();
  const parsed = GroupIdSchema.safeParse(params.id);
  if (!parsed.success) return null;
  const id = parsed.data;
  const g = groupOf(session, id);

  const pick = (model: FlashModelId | null) => {
    dispatch({ type: 'setModel', id, model });
    router.back();
  };

  return (
    <ScrollView className="px-5 pt-5">
      <Text className="mb-3 text-[13px] tracking-wide text-mid">
        {t('settings.headFor', { id })}
      </Text>
      {session.studio.map((mid) => {
        const m = findModel(mid);
        if (!m) return null;
        const on = g.model === m.id;
        return (
          <Item
            key={m.id}
            on={on}
            label={m.name}
            detail={`${m.ws ? `${m.ws} Ws · ` : ''}${t('common.min', { power: fraction(m.floor) })}`}
            onPress={() => pick(m.id)}
          />
        );
      })}
      <Item
        on={g.model === null}
        label={t('common.unknown')}
        detail={t('common.min', { power: '1/256' })}
        onPress={() => pick(null)}
      />
      <Pressable onPress={() => router.push('/studio')} className="mt-2 border-t border-line2 py-4">
        <Text className="text-[15px] text-mid">
          {t('group.studioLights')} <Text className="text-dim">{session.studio.length}</Text>
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function Item({
  on,
  label,
  detail,
  onPress,
}: {
  on: boolean;
  label: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`mb-1 flex-row justify-between rounded-lg px-3 py-3.5 ${on ? 'bg-fg' : 'active:bg-raised'}`}
    >
      <Text className={`text-[15px] ${on ? 'font-semibold text-black' : 'text-fg'}`}>{label}</Text>
      <Text className={`text-[13px] ${on ? 'text-[#555]' : 'text-dim'}`}>{detail}</Text>
    </Pressable>
  );
}
