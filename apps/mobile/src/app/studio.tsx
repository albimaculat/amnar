import { LANGUAGES, useTranslation } from '@amnar/i18n';
import { CATALOG, CATEGORIES, fraction, GROUP_IDS } from '@amnar/core';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Segmented } from '../components/controls';
import { color } from '../components/theme';
import { useAmnar } from '../state/AmnarProvider';

/** Settings: how many channels the list shows, and the lights the user owns (only those appear
 *  in each group's head picker). */
export default function Studio() {
  const { t } = useTranslation();
  const { session, dispatch } = useAmnar();
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();

  return (
    <ScrollView className="px-5 pt-5" keyboardShouldPersistTaps="handled">
      <Text className="text-[17px] text-fg">{t('common.settings')}</Text>
      <View className="mt-4 flex-row items-center gap-4">
        <Text className="text-[15px] text-fg">{t('settings.language')}</Text>
        <Segmented
          options={LANGUAGES}
          value={session.language}
          onChange={(language) => dispatch({ type: 'setLanguage', language })}
        />
      </View>
      <ChannelCount
        count={session.visibleCount}
        onChange={(count) => dispatch({ type: 'setVisibleCount', count })}
      />
      <Text className="mt-5 text-[17px] text-fg">
        {t('settings.studio')}{' '}
        <Text className="text-dim">{t('settings.selected', { count: session.studio.length })}</Text>
      </Text>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder={t('settings.searchModel')}
        placeholderTextColor={color.dim}
        autoCorrect={false}
        className="mt-3 mb-2 h-10 rounded-lg border border-line2 px-3 text-[15px] text-fg"
      />
      {CATEGORIES.map((cat) => {
        const models = CATALOG.filter(
          (m) => m.category === cat && (!query || m.name.toLowerCase().includes(query)),
        );
        if (!models.length) return null;
        return (
          <View key={cat} className="mt-4">
            <Text className="border-b border-line pb-2 text-[11px] tracking-widest text-dim">
              {t(`settings.categories.${cat}`).toUpperCase()}
            </Text>
            {models.map((m) => {
              const owned = session.studio.includes(m.id);
              return (
                <Pressable
                  key={m.id}
                  onPress={() => dispatch({ type: 'toggleOwned', model: m.id })}
                  className="flex-row items-center gap-3 border-b border-[#0c0c0c] py-3"
                >
                  <View
                    className={`h-4 w-4 rounded-[3px] border ${owned ? 'border-fg bg-fg' : 'border-[#444]'}`}
                  />
                  <Text className={`flex-1 text-[15px] ${owned ? 'text-fg' : 'text-mid'}`}>
                    {m.name}
                  </Text>
                  <Text className="text-[13px] text-dim">
                    {m.ws ? `${m.ws} Ws · ` : ''}
                    {fraction(m.floor)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        );
      })}
      <Text className="mt-4 mb-10 text-xs text-dim">{t('settings.studioHint')}</Text>
    </ScrollView>
  );
}

/** − N + for the number of channels in the list, with the letters that stay visible. */
function ChannelCount({ count, onChange }: { count: number; onChange: (n: number) => void }) {
  const { t } = useTranslation();
  return (
    <View className="mt-4 gap-2 border-b border-line pb-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-[15px] text-fg">{t('settings.channels')}</Text>
        <View className="flex-row items-center gap-2">
          {(['−', '+'] as const).map((sign) => (
            <Pressable
              key={sign}
              disabled={sign === '−' ? count <= 1 : count >= 16}
              onPress={() => onChange(count + (sign === '+' ? 1 : -1))}
              className={`h-10 w-12 items-center justify-center rounded-lg border border-line2 active:bg-raised`}
            >
              <Text className="text-lg text-mid">{sign}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text className="text-[13px] tracking-widest text-mid">
        <Text className="text-[17px] text-fg">{count}</Text>
        {'   '}
        {GROUP_IDS.slice(0, count).join(' ')}
        <Text className="text-off"> {GROUP_IDS.slice(count).join(' ')}</Text>
      </Text>
      <Text className="text-xs text-dim">{t('settings.channelsHint')}</Text>
    </View>
  );
}
