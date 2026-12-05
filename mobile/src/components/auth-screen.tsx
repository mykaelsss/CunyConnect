import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const BRAND_BLUE = '#012892';
const CUNY_LOGO = require('../../assets/images/icon.png');

/**
 * The layout every signing-in screen shares: a title and explanation, then the fields and buttons,
 * kept clear of the keyboard, with an error the Student needs to see shown above the buttons.
 */
export function AuthScreen({
  title,
  subtitle,
  campusName,
  error,
  notice,
  fields,
  actions,
  footer,
}: {
  title: string;
  subtitle: string;
  campusName?: string;
  error?: string | null;
  /** Good news worth pointing out, such as a new code being on its way. */
  notice?: string | null;
  fields: ReactNode;
  actions: ReactNode;
  footer?: ReactNode;
}) {
  const theme = useTheme();

  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
        <ScrollView
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.headerText}>
              <ThemedText accessibilityRole="header" style={styles.title}>{title}</ThemedText>
              {campusName ? <ThemedText style={styles.campus}>{campusName}</ThemedText> : null}
            </View>
            <Image
              source={CUNY_LOGO}
              style={styles.logo}
              contentFit="contain"
              accessible
              accessibilityLabel="CUNY Connect"
            />
          </View>

          <View style={styles.form}>
            <ThemedText themeColor="textSecondary">{subtitle}</ThemedText>
            <View style={styles.fields}>{fields}</View>

            {error ? (
              <ThemedText themeColor="danger" accessibilityRole="alert">
                {error}
              </ThemedText>
            ) : null}
            {notice ? <ThemedText accessibilityRole="alert" themeColor="textSecondary">{notice}</ThemedText> : null}

            <View style={styles.actions}>{actions}</View>
          </View>

          {footer ? (
            <View style={[styles.footer, { borderColor: theme.backgroundSelected }]}>{footer}</View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    gap: Spacing.four,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.five,
  },
  header: {
    backgroundColor: BRAND_BLUE,
    borderRadius: 20,
    minHeight: 132,
    paddingLeft: Spacing.four,
    paddingRight: Spacing.three,
    paddingVertical: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  headerText: {
    flex: 1,
    gap: Spacing.two,
  },
  title: {
    color: '#FFFFFF',
    fontFamily: Fonts.serif,
    fontSize: 36,
    lineHeight: 41,
    fontWeight: '600',
    letterSpacing: -0.7,
  },
  campus: {
    color: '#DFE8FF',
    fontSize: 14,
    lineHeight: 20,
  },
  logo: {
    width: 70,
    height: 70,
  },
  form: {
    gap: Spacing.three,
  },
  fields: {
    gap: Spacing.three,
  },
  actions: {
    gap: Spacing.one,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
  },
});
