import { PermissionsAndroid, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { toPickResult, type PickResult } from './pickedPhoto';

/** Port used by the screens, so they never depend on expo-image-picker directly. */
export interface PhotoPicker {
  pick(): Promise<PickResult>;
}

/**
 * Android 10+ hides the GPS tags of library photos unless this permission is granted.
 * Best effort: a refusal only means photos are sent without GPS, which is allowed.
 */
async function requestAndroidLocationAccess(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_MEDIA_LOCATION);
  } catch {
    // ignore: GPS stays optional
  }
}

export const expoPhotoPicker: PhotoPicker = {
  async pick() {
    await requestAndroidLocationAccess();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      exif: true,
      // iPhones shoot HEIF by default; ask iOS for the most compatible representation (JPEG).
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (result.canceled) return { photos: [], skipped: [] };
    return toPickResult(result.assets);
  },
};
