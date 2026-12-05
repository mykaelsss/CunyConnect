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

/**
 * Asks the Student to pick one of `options`, such as a reason for reporting a Post, and resolves it,
 * or undefined if they cancelled. iOS lists every option in an action sheet. Android alerts hold
 * only three buttons and web has only the browser's confirm dialog, so there a single
 * `actionLabel` button stands for the last option.
 */
export function chooseOption(
  title: string,
  message: string,
  options: string[],
  actionLabel: string,
): Promise<string | undefined> {
  const last = options[options.length - 1];
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`) ? last : undefined);
  }
  return new Promise((resolve) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, message, options: [...options, 'Cancel'], cancelButtonIndex: options.length },
        (index) => resolve(options[index]),
      );
      return;
    }
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(undefined) },
        { text: actionLabel, onPress: () => resolve(last) },
      ],
      { cancelable: true, onDismiss: () => resolve(undefined) },
    );
  });
}
