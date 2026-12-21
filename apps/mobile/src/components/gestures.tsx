import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Points of horizontal travel per tenth of a stop when dragging a number. */
export const STEP_PX = 10;

const tick = () => void Haptics.selectionAsync();

/**
 * Horizontal drag on a number that reports whole steps (right = positive). Tracking runs on
 * the UI thread; React only hears about whole steps. Vertical movement goes to the scroll view.
 */
export function HorizontalSteps({
  onStep,
  children,
  enabled = true,
}: {
  onStep: (steps: number) => void;
  children: ReactNode;
  enabled?: boolean;
}) {
  const taken = useSharedValue(0);
  const emit = (steps: number) => {
    tick();
    onStep(steps);
  };
  const pan = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onBegin(() => {
      taken.value = 0;
    })
    .onUpdate((e) => {
      const steps = Math.trunc(e.translationX / STEP_PX);
      if (steps !== taken.value) {
        scheduleOnRN(emit, steps - taken.value);
        taken.value = steps;
      }
    });
  return <GestureDetector gesture={pan}>{children}</GestureDetector>;
}
