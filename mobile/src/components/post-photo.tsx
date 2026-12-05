import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PhotoViewer } from '@/components/photo-viewer';
import { useTheme } from '@/hooks/use-theme';

// The tallest and widest shapes a photo keeps in the feed; anything beyond is cropped to fit.
const TALLEST = 4 / 5;
const WIDEST = 1.91;
// Used for older Posts with no saved size, until their photo loads.
const LOADING_RATIO = 4 / 3;

/**
 * A photo in a Post, shown at its own shape so it fills the full width without gray bars.
 * Tapping it opens the Post from a feed or the full-screen photo on the detail page.
 */
export function PostPhoto({
  uri,
  ratio: savedRatio,
  label = 'Post photo',
  onOpenPost,
}: {
  uri: string;
  /** The photo's width divided by its height, when it was saved with the Post. */
  ratio?: number;
  label?: string;
  onOpenPost?: () => void;
}) {
  const theme = useTheme();
  const [measuredRatio, setMeasuredRatio] = useState<number | null>(null);
  const ratio = savedRatio ?? measuredRatio;
  const [open, setOpen] = useState(false);

  const shown = Math.min(WIDEST, Math.max(TALLEST, ratio ?? LOADING_RATIO));

  return (
    <>
      <Pressable
        accessibilityRole={onOpenPost ? 'link' : 'imagebutton'}
        accessibilityLabel={label}
        accessibilityHint={onOpenPost ? 'Opens the Post and its discussion' : 'Opens the photo full screen'}
        onPress={onOpenPost ?? (() => setOpen(true))}
        style={({ pressed }) => [styles.frame, pressed && styles.pressed]}>
        <Image
          source={uri}
          contentFit="cover"
          transition={180}
          onLoad={
            savedRatio
              ? undefined
              : (event) => setMeasuredRatio(event.source.width / event.source.height)
          }
          style={[styles.photo, { aspectRatio: shown, backgroundColor: theme.backgroundElement }]}
        />
        {/* A faint edge so white or very light photos don't melt into the page. */}
        <View
          pointerEvents="none"
          style={[styles.edge, { borderColor: theme.text, opacity: 0.08 }]}
        />
      </Pressable>
      {!onOpenPost && (
        <PhotoViewer
          uri={uri}
          ratio={ratio ?? LOADING_RATIO}
          label={label}
          visible={open}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

const RADIUS = 14;

const styles = StyleSheet.create({
  frame: { marginVertical: 6, borderRadius: RADIUS, overflow: 'hidden' },
  pressed: { opacity: 0.85 },
  photo: { width: '100%' },
  edge: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
