import type { Campus } from '@cuny-connect/shared/campuses';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useReduceMotion } from '@/hooks/use-reduce-motion';
import { useTheme } from '@/hooks/use-theme';

/**
 * The Campus name shown in the feed header, which opens a picker of every Campus.
 * Choosing one switches the feed to it; the Home Campus is tagged so it is easy to return to.
 */
export function CampusSwitcher({
  campuses,
  selectedId,
  homeCampusId,
  onSelect,
}: {
  campuses: Campus[];
  selectedId: string;
  homeCampusId: string;
  onSelect: (campusId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = campuses.find((campus) => campus.id === selectedId);
  if (!selected) return null;

  function choose(campusId: string) {
    setOpen(false);
    if (campusId !== selectedId) onSelect(campusId);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Campus: ${selected.name}. Switch campus`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}>
        <SymbolView
          name={{ ios: 'building.columns', android: 'account_balance', web: 'account_balance' }}
          size={16}
          tintColor="rgba(255, 255, 255, 0.82)"
        />
        <ThemedText type="smallBold" style={styles.triggerLabel} numberOfLines={1}>
          {selected.name}
        </ThemedText>
        <SymbolView
          name={{ ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
          size={12}
          weight="semibold"
          tintColor="rgba(255, 255, 255, 0.82)"
        />
      </Pressable>

      <CampusPicker
        visible={open}
        campuses={campuses}
        selectedId={selectedId}
        homeCampusId={homeCampusId}
        onChoose={choose}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function CampusPicker({
  visible,
  campuses,
  selectedId,
  homeCampusId,
  onChoose,
  onClose,
}: {
  visible: boolean;
  campuses: Campus[];
  selectedId: string;
  homeCampusId: string;
  onChoose: (campusId: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent>
      <Pressable
        style={styles.scrim}
        accessibilityRole="button"
        accessibilityLabel="Close campus picker"
        onPress={onClose}
      />
      <View style={styles.sheetWrap} pointerEvents="box-none">
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: theme.background }]}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.grabber} />
            <ThemedText accessibilityRole="header" style={styles.sheetTitle}>
              Choose a campus
            </ThemedText>
            <FlatList
              data={campuses}
              keyExtractor={(campus) => campus.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <CampusRow
                  campus={item}
                  selected={item.id === selectedId}
                  isHome={item.id === homeCampusId}
                  onPress={() => onChoose(item.id)}
                />
              )}
            />
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

function CampusRow({
  campus,
  selected,
  isHome,
  onPress,
}: {
  campus: Campus;
  selected: boolean;
  isHome: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={isHome ? `${campus.name}, your home campus` : campus.name}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected ? '#EDF2FF' : theme.backgroundElement,
          borderLeftColor: selected ? '#223D82' : 'transparent',
          opacity: pressed ? 0.75 : 1,
        },
      ]}>
      <View style={styles.rowText}>
        <View style={styles.rowName}>
          <ThemedText style={[styles.campusName, selected && styles.campusNameSelected]} numberOfLines={1}>
            {campus.name}
          </ThemedText>
          {isHome && (
            <View style={styles.homeTag}>
              <ThemedText type="small" style={styles.homeTagLabel}>
                Home
              </ThemedText>
            </View>
          )}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {campus.shortCode}
        </ThemedText>
      </View>
      {selected && (
        <SymbolView
          name={{ ios: 'checkmark', android: 'check', web: 'check' }}
          size={15}
          tintColor="#223D82"
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    minHeight: 32,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  triggerLabel: { color: 'rgba(255, 255, 255, 0.88)', flexShrink: 1 },
  pressed: { opacity: 0.8 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    maxHeight: '80%',
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(128, 128, 128, 0.4)',
    marginBottom: Spacing.three,
  },
  sheetTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    marginBottom: Spacing.three,
    paddingHorizontal: 2,
  },
  list: { flexGrow: 0 },
  listContent: { paddingBottom: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    paddingRight: Spacing.three,
    paddingLeft: 14,
    borderRadius: 12,
    borderLeftWidth: 3,
    marginBottom: Spacing.two,
  },
  rowText: { flex: 1, gap: 2 },
  rowName: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  campusName: { fontSize: 17, lineHeight: 24, fontWeight: '500', flexShrink: 1 },
  campusNameSelected: { color: '#223D82', fontWeight: '600' },
  homeTag: {
    backgroundColor: '#223D82',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  homeTagLabel: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
});
