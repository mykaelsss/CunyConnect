import { appleMapsDirectionsUrl, googleMapsDirectionsUrl } from '@cuny-connect/shared/events';
import { ActionSheetIOS, Linking, Platform } from 'react-native';

/**
 * Opens directions to an address. On iPhone the Student picks Apple Maps or Google Maps; elsewhere Google Maps opens
 * (in the app if installed, otherwise the browser), since a maps URL works everywhere.
 */
export function openDirections(address: string) {
  const google = googleMapsDirectionsUrl(address);
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: address, options: ['Apple Maps', 'Google Maps', 'Cancel'], cancelButtonIndex: 2 },
      (index) => {
        if (index === 0) void Linking.openURL(appleMapsDirectionsUrl(address));
        if (index === 1) void Linking.openURL(google);
      },
    );
    return;
  }
  void Linking.openURL(google);
}
