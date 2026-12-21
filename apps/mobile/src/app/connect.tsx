import { useTranslation } from '@amnar/i18n';
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { color } from '../components/theme';
import { useAmnar } from '../state/AmnarProvider';

/** Trigger list from the last scan, rescan, and the Bluetooth password. */
export default function Connect() {
  const { t } = useTranslation();
  const { found, link, scan, connect, password, setPassword } = useAmnar();
  const scanning = link.kind === 'scanning';
  const connectingTo = link.kind === 'connecting' ? link.name : null;

  return (
    <ScrollView className="px-5 pt-5" keyboardShouldPersistTaps="handled">
      <View className="flex-row items-center justify-between">
        <Text className="text-[17px] text-fg">{t('connect.title')}</Text>
        <Pressable
          disabled={scanning}
          onPress={() => void scan()}
          className="h-9 justify-center rounded-lg border border-line2 px-3"
        >
          <Text className="text-[13px] text-mid">
            {scanning ? t('common.searching') : t('common.searchAgain')}
          </Text>
        </Pressable>
      </View>

      {found.length === 0 && !scanning && (
        <Text className="mt-4 text-[15px] leading-6 text-mid">{t('connect.empty')}</Text>
      )}

      <View className="mt-3">
        {found.map((trigger) => (
          <Pressable
            key={trigger.name}
            disabled={connectingTo !== null}
            onPress={async () => {
              if (await connect(trigger.name)) router.back();
            }}
            className="flex-row items-center justify-between border-b border-line py-4 active:bg-raised"
          >
            <Text className="text-[17px] text-fg">{trigger.name}</Text>
            <Text className="text-[13px] text-mid">
              {link.kind === 'connected' && link.name === trigger.name
                ? t('common.connected')
                : connectingTo === trigger.name
                  ? t('common.connecting')
                  : trigger.rssi !== null
                    ? `${trigger.rssi} dBm`
                    : ''}
            </Text>
          </Pressable>
        ))}
      </View>

      <View className="mt-6 flex-row items-center gap-3">
        <Text className="text-[13px] text-mid">{t('connect.password')}</Text>
        <TextInput
          value={password}
          onChangeText={(v) => setPassword(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          placeholderTextColor={color.dim}
          className="h-10 w-28 rounded-lg border border-line2 px-3 text-[15px] text-fg"
        />
        <Text className="text-xs text-dim">{t('connect.passwordDefault')}</Text>
      </View>
    </ScrollView>
  );
}
