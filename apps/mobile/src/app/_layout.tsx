import '../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { color } from '../components/theme';
import { AmnarProvider } from '../state/AmnarProvider';

/** Native form sheets with a grabber, on the app's dark sheet color. */
const sheet = (detent: number | 'fit') => ({
  presentation: 'formSheet' as const,
  sheetAllowedDetents: detent === 'fit' ? ('fitToContents' as const) : [detent],
  sheetGrabberVisible: true,
  sheetCornerRadius: 22,
  contentStyle: { backgroundColor: color.sheet },
});

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
      <AmnarProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="group/[id]" options={sheet('fit')} />
          <Stack.Screen name="all" options={sheet('fit')} />
          <Stack.Screen name="model/[id]" options={sheet(0.6)} />
          <Stack.Screen name="studio" options={sheet(0.94)} />
          <Stack.Screen name="connect" options={sheet(0.7)} />
        </Stack>
      </AmnarProvider>
    </GestureHandlerRootView>
  );
}
