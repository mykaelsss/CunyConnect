import { ActionSheetIOS, Alert, Platform } from 'react-native';

/**
 * Offers one action the Student can't undo, such as deleting a Post, from a "…" menu.
 * Resolves true only if they chose `actionLabel`. iOS shows an action sheet, Android an alert,
 * and web, where Alert does nothing, the browser's confirm dialog.
 */
export function confirmDestructive(title: string, message: string, actionLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, message, options: [actionLabel, 'Cancel'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
        (index) => resolve(index === 0),
      );
      return;
    }
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: actionLabel, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
