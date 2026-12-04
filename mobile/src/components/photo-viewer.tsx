import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
// How far, or how fast, a downward swipe has to go to close the viewer.
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;
const SETTLE = { damping: 24, stiffness: 260 } as const;

function clamp(value: number, min: number, max: number) {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

/**
 * A photo shown full screen on black.
 * Pinch or double-tap to zoom, drag to look around while zoomed,
 * and swipe down (or tap Close) to go back.
 */
export function PhotoViewer({
  uri,
  ratio,
  label,
  visible,
  onClose,
}: {
  uri: string;
  /** The photo's width divided by its height. */
  ratio: number;
  label: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [chrome, setChrome] = useState(true);
  const toggleChrome = () => setChrome((shown) => !shown);

  // The size the photo takes on screen at 1x: as large as fits, keeping its shape.
  const fitWidth = Math.min(width, height * ratio);
  const fitHeight = fitWidth / ratio;

  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ scale: 1, x: 0, y: 0 });

  // Each time the viewer opens, start from the whole photo with the Close button showing.
  function reset() {
    scale.set(1);
    x.set(0);
    y.set(0);
    setChrome(true);
  }

  // How far the photo can move at a given zoom before its edge comes away from the screen's edge.
  function bounds(atScale: number) {
    'worklet';
    return {
      x: Math.max(0, (fitWidth * atScale - width) / 2),
      y: Math.max(0, (fitHeight * atScale - height) / 2),
    };
  }

  function settle() {
    'worklet';
    const nextScale = clamp(scale.get(), 1, MAX_SCALE);
    const limit = bounds(nextScale);
    scale.set(withSpring(nextScale, SETTLE));
    x.set(withSpring(clamp(x.get(), -limit.x, limit.x), SETTLE));
    y.set(withSpring(clamp(y.get(), -limit.y, limit.y), SETTLE));
  }

  function remember() {
    'worklet';
    start.set({ scale: scale.get(), x: x.get(), y: y.get() });
  }

  const pinch = usePinchGesture({
    onActivate: remember,
    onUpdate: (event) => {
      'worklet';
      const from = start.get();
      // Below 1x the photo resists, so pinching in feels springy rather than shrinking away.
      const raw = from.scale * event.scale;
      const next = raw < 1 ? 1 - (1 - raw) / 3 : Math.min(raw, MAX_SCALE * 1.15);
      // Keep the point between the fingers under the fingers.
      const focalX = event.focalX - width / 2;
      const focalY = event.focalY - height / 2;
      const grow = next / from.scale;
      scale.set(next);
      x.set(focalX - (focalX - from.x) * grow);
      y.set(focalY - (focalY - from.y) * grow);
    },
    onDeactivate: settle,
  });

  const pan = usePanGesture({
    maxPointers: 2,
    onActivate: remember,
    onUpdate: (event) => {
      'worklet';
      const from = start.get();
      if (from.scale <= 1.01) {
        // At 1x, dragging follows the finger, mostly downward, to close.
        x.set(event.translationX * 0.4);
        y.set(event.translationY);
        return;
      }
      x.set(from.x + event.translationX);
      y.set(from.y + event.translationY);
    },
    onDeactivate: (event) => {
      'worklet';
      if (start.get().scale <= 1.01 && scale.get() <= 1.01) {
        if (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
          y.set(withTiming(height, { duration: 200 }, () => scheduleOnRN(onClose)));
          return;
        }
        x.set(withSpring(0, SETTLE));
        y.set(withSpring(0, SETTLE));
        return;
      }
      settle();
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onDeactivate: (event) => {
      'worklet';
      if (event.canceled) return;
      if (scale.get() > 1.01) {
        scale.set(withSpring(1, SETTLE));
        x.set(withSpring(0, SETTLE));
        y.set(withSpring(0, SETTLE));
        return;
      }
      const limit = bounds(DOUBLE_TAP_SCALE);
      const tapX = event.x - width / 2;
      const tapY = event.y - height / 2;
      scale.set(withSpring(DOUBLE_TAP_SCALE, SETTLE));
      x.set(withSpring(clamp(-tapX * (DOUBLE_TAP_SCALE - 1), -limit.x, limit.x), SETTLE));
      y.set(withSpring(clamp(-tapY * (DOUBLE_TAP_SCALE - 1), -limit.y, limit.y), SETTLE));
    },
  });

  const singleTap = useTapGesture({
    onDeactivate: (event) => {
      'worklet';
      if (!event.canceled) scheduleOnRN(toggleChrome);
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, useExclusiveGestures(doubleTap, singleTap));

  const photoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));

  // The black fades as the photo is dragged down, showing the feed underneath.
  const backdropStyle = useAnimatedStyle(() => ({
    opacity:
      scale.get() > 1.01 ? 1 : interpolate(Math.abs(y.get()), [0, height * 0.6], [1, 0], 'clamp'),
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onShow={reset}
      onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
        <GestureDetector gesture={gesture}>
          <Animated.View style={styles.stage}>
            <Animated.View style={[{ width: fitWidth, height: fitHeight }, photoStyle]}>
              <Image
                accessible
                accessibilityLabel={label}
                accessibilityHint="Pinch or double-tap to zoom. Swipe down to close."
                source={uri}
                contentFit="contain"
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          </Animated.View>
        </GestureDetector>
        {chrome && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => [
              styles.close,
              { top: insets.top + 8, right: insets.right + 16 },
              pressed && styles.pressed,
            ]}>
            <SymbolView
              name={{ ios: 'xmark', android: 'close', web: 'close' }}
              size={17}
              weight="semibold"
              tintColor="#ffffff"
            />
          </Pressable>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { backgroundColor: '#000000' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  close: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  pressed: { opacity: 0.6 },
});
