import { signOut } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { router, usePathname } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ProfilePhoto } from '@/components/profile-photo';
import { SidePanel } from '@/components/side-panel';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export function ProfileMenu() {
  const student = useSignedInStudent();
  const theme = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const profile = student?.profile;
  if (!student || !profile) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile menu"
        accessibilityState={{ expanded: menuOpen }}
        onPress={() => setMenuOpen(true)}
        style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: theme.backgroundElement }]}
      >
        <ProfilePhoto uri={profile.photoPath ? profilePhotoUrl(supabase, profile.photoPath) : null} size={32} />
      </Pressable>
      <SidePanel visible={menuOpen} onClose={() => setMenuOpen(false)}>
        <MenuContents onClose={() => setMenuOpen(false)} />
      </SidePanel>
    </>
  );
}

function MenuContents({ onClose }: { onClose: () => void }) {
  const student = useSignedInStudent();
  const theme = useTheme();
  const pathname = usePathname();
  const { state: campuses } = useCampuses(supabase);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = student?.profile;
  if (!student || !profile) {
    return null;
  }

  const homeCampus =
    campuses.status === 'loaded'
      ? campuses.campuses.find((campus) => campus.id === student.homeCampusId)?.name
      : undefined;

  function open(path: 'profile' | 'settings' | 'clubs' | 'sections') {
    onClose();
    router.navigate(`/${path}`);
  }

  async function onSignOut() {
    setError(null);
    setSigningOut(true);
    try {
      await signOut(supabase);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not sign out.'));
      setSigningOut(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <View style={styles.panelTop}>
        <IconButton
          icon={{ ios: 'xmark', android: 'close', web: 'close' }}
          label="Close menu"
          onPress={onClose}
        />
      </View>

      <View style={styles.panelIdentity}>
        <ProfilePhoto uri={profile.photoPath ? profilePhotoUrl(supabase, profile.photoPath) : null} size={52} />
        <View style={styles.panelName}>
          <ThemedText style={styles.panelNameText} numberOfLines={2}>
            {profile.name}
          </ThemedText>
          {homeCampus && (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {homeCampus}
            </ThemedText>
          )}
        </View>
      </View>

      <View style={[styles.panelSection, { borderTopColor: theme.backgroundSelected }]}>
        <MenuRow
          icon={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }}
          label="My profile"
          selected={pathname.endsWith('/profile')}
          onPress={() => open('profile')}
        />
        <MenuRow
          icon={{ ios: 'book', android: 'menu_book', web: 'menu_book' }}
          label="My sections"
          selected={pathname.endsWith('/sections')}
          onPress={() => open('sections')}
        />
        <MenuRow
          icon={{ ios: 'person.3', android: 'groups', web: 'groups' }}
          label="Clubs"
          selected={pathname.endsWith('/clubs')}
          onPress={() => open('clubs')}
        />
        <MenuRow
          icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
          label="Settings"
          selected={pathname.endsWith('/settings')}
          onPress={() => open('settings')}
        />
      </View>

      <View style={[styles.panelBottom, { borderTopColor: theme.backgroundSelected }]}>
        {error && (
          <ThemedText themeColor="danger" accessibilityRole="alert" style={styles.panelError}>
            {error}
          </ThemedText>
        )}
        <MenuRow
          icon={{
            ios: 'rectangle.portrait.and.arrow.right',
            android: 'logout',
            web: 'logout',
          }}
          label="Sign out"
          busy={signingOut}
          onPress={onSignOut}
        />
      </View>
    </ScrollView>
  );
}

type Icon = ComponentProps<typeof SymbolView>['name'];

/** A 44-point round icon button, used for the menu and its close button. */
function IconButton({ icon, label, onPress }: { icon: Icon; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: theme.backgroundElement }]}
    >
      <SymbolView name={icon} size={22} tintColor={theme.text} />
    </Pressable>
  );
}

/** One full-width choice in the menu panel. */
function MenuRow({
  icon,
  label,
  onPress,
  busy = false,
  selected = false,
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  busy?: boolean;
  selected?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy, selected }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        (pressed || selected) && { backgroundColor: theme.backgroundElement },
      ]}
    >
      <SymbolView name={icon} size={20} tintColor={selected ? theme.accent : theme.textSecondary} />
      <ThemedText style={styles.menuLabel}>{label}</ThemedText>
      {busy && <ActivityIndicator />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelTop: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.two,
  },
  panelIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
  },
  panelName: {
    flex: 1,
    gap: Spacing.half,
  },
  // The same serif as the Your Posts heading.
  panelNameText: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '600',
    letterSpacing: -0.4,
  },
  panelSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  panelBottom: {
    marginTop: 'auto',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  panelError: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  menuRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  menuLabel: {
    flex: 1,
  },
});
