/** Native printing through expo-print; PDF export through expo-print + expo-sharing. */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export type PrintOutcome = 'done' | 'cancelled';

/** iOS rejects when the user closes the print UI without printing; that is not an error. */
export function isUserCancellation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /did not complete|cancel/i.test(message);
}

export async function printHtml(html: string): Promise<PrintOutcome> {
  try {
    await Print.printAsync({ html });
    return 'done';
  } catch (error) {
    if (isUserCancellation(error)) return 'cancelled';
    throw error;
  }
}

/** Renders a PDF and opens the share sheet so the officer can save or send it. */
export async function exportPdf(html: string, dialogTitle = 'Export print batch'): Promise<PrintOutcome> {
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) {
    // No share target (rare on devices): fall back to the print UI, which can also save a PDF.
    return printHtml(html);
  }
  try {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle });
    return 'done';
  } catch (error) {
    if (isUserCancellation(error)) return 'cancelled';
    throw error;
  }
}
