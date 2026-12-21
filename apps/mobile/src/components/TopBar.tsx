import { useTranslation } from '@amnar/i18n';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useAmnar } from '../state/AmnarProvider';
import { BatteryIcon, BluetoothIcon, CogIcon, MoonIcon } from './icons';
import { color } from './theme';

/** Trigger name and status icons; Bluetooth opens the connect sheet, the cog the studio. */
export function TopBar() {
  const { t } = useTranslation();
  const { link, ready, session, error } = useAmnar();
  const connected = link.kind === 'connected';
  const label =
    link.kind === 'connected'
      ? link.name
      : link.kind === 'connecting'
        ? `${link.name}…`
        : link.kind === 'scanning'
          ? t('status.scanning')
          : t('status.notConnected');
  return (
    <View className="border-b border-line">
      <View className="flex-row items-center justify-between px-[18px] pt-1.5 pb-3">
        <Pressable
          onPress={() => router.push('/connect')}
          className="flex-row items-center gap-2"
          hitSlop={8}
        >
          <Text className={`text-base ${connected ? 'font-bold text-fg' : 'text-mid'}`}>
            {label}
          </Text>
          <BluetoothIcon color={connected ? color.fg : color.dim} />
          {connected &&
            (session.master.standby ? (
              <MoonIcon />
            ) : (
              // Shown only once the trigger has sent a recycle status; some never do.
              ready !== null && <BatteryIcon color={ready ? color.fg : color.dim} />
            ))}
        </Pressable>
        <Pressable onPress={() => router.push('/studio')} hitSlop={10}>
          <CogIcon />
        </Pressable>
      </View>
      {error && <Text className="px-[18px] pb-2 text-xs text-mid">{error}</Text>}
    </View>
  );
}
