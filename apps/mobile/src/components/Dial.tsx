import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { color } from './theme';

type Props = {
  /** Current position in tenths of a stop, brighter = larger. */
  value: number;
  min: number;
  max: number;
  /** Label for a whole-stop mark, e.g. `1/8` or `+1`. */
  label: (tenths: number) => string;
  /** Called with the change in tenths whenever the ring crosses a notch. */
  onStep: (tenths: number) => void;
  height?: number;
};

/** Points between notches (0.1 stop). */
const NOTCH = 14;

const haptic = (wholeStop: boolean) =>
  void (wholeStop
    ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    : Haptics.selectionAsync());

/**
 * Lens-ring dial. The whole ruler is drawn once and slides on the UI thread, so it follows the
 * finger continuously; React only hears about whole notches. Dragging left brings brighter
 * values in. On release the ring settles on the nearest notch; external changes (buttons,
 * linked groups) animate it to the new value.
 */
export function Dial({ value, min, max, label, onStep, height = 74 }: Props) {
  const [width, setWidth] = useState(0);
  const offset = useSharedValue(-value * NOTCH);
  const dragging = useSharedValue(false);
  const start = useSharedValue(0);
  const last = useSharedValue(value);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    if (dragging.value) return;
    last.value = value;
    offset.value = withTiming(-value * NOTCH, { duration: 160 });
  }, [value, dragging, last, offset]);

  const emit = (delta: number, wholeStop: boolean) => {
    haptic(wholeStop);
    onStep(delta);
  };
  /** After a drag, snap to the value the reducer actually kept (links or floors may clamp it). */
  const settle = () => {
    last.value = latest.current;
    offset.value = withSpring(-latest.current * NOTCH, { damping: 20, stiffness: 260 });
    dragging.value = false;
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onBegin(() => {
      dragging.value = true;
      start.value = offset.value;
    })
    .onUpdate((e) => {
      const lo = -max * NOTCH;
      const hi = -min * NOTCH;
      const next = Math.min(hi, Math.max(lo, start.value + e.translationX));
      offset.value = next;
      const v = Math.round(-next / NOTCH);
      if (v !== last.value) {
        scheduleOnRN(emit, v - last.value, v % 10 === 0);
        last.value = v;
      }
    })
    .onFinalize(() => {
      scheduleOnRN(settle);
    });

  const ruler = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  const marks: number[] = [];
  for (let t = min; t <= max; t++) marks.push(t);

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height }}
        className="overflow-hidden border-y border-line"
      >
        {width > 0 && (
          <Animated.View
            style={[{ position: 'absolute', left: width / 2, top: 0, bottom: 0 }, ruler]}
          >
            {marks.map((t) => {
              const whole = t % 10 === 0;
              return (
                <View
                  key={t}
                  style={{ position: 'absolute', left: t * NOTCH, bottom: 0, alignItems: 'center' }}
                >
                  {whole && (
                    <Text
                      style={{
                        position: 'absolute',
                        bottom: 30,
                        width: 60,
                        left: -30,
                        textAlign: 'center',
                        fontSize: 11,
                        color: color.dim,
                      }}
                    >
                      {label(t)}
                    </Text>
                  )}
                  <View style={{ width: 1, height: whole ? 22 : 10, backgroundColor: '#3a3a3a' }} />
                </View>
              );
            })}
          </Animated.View>
        )}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: width / 2 - 1,
            top: 0,
            bottom: 0,
            width: 2,
            backgroundColor: color.fg,
          }}
        />
      </View>
    </GestureDetector>
  );
}
