/** Picks a square vendor photo from the library and returns it as a data URI (or null if cancelled). */
import * as ImagePicker from 'expo-image-picker';

export async function pickVendorPhoto(): Promise<string | null> {
  // No permission request is needed to launch the image library (expo-image-picker docs, SDK 58).
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.6,
    base64: true,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  if (asset.base64) {
    // Native returns JPEG data; web returns the original file's bytes with its MIME type.
    const mime = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
    return `data:${mime};base64,${asset.base64}`;
  }
  if (asset.uri.startsWith('data:image/')) return asset.uri;
  throw new Error('The selected photo could not be read. Try a JPG or PNG image.');
}
