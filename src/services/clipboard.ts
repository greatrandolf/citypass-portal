/**
 * Clipboard wrapper (expo-clipboard; SDK 58: Android, iOS and web). The instance lives in
 * `instances.ts`, so Jest swaps in a fake that records copied text.
 */
import * as Clipboard from 'expo-clipboard';

export type ClipboardService = {
  /** Resolves true when the text was copied (on web the browser may refuse). */
  copy(text: string): Promise<boolean>;
};

export const expoClipboardService: ClipboardService = {
  async copy(text) {
    try {
      // Activation links are credentials: hide them from Android clipboard previews.
      return await Clipboard.setStringAsync(text, { android: { isSensitive: true } });
    } catch {
      return false;
    }
  },
};
