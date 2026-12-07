import { create } from 'qrcode/lib/core/qrcode';

/** Modules of quiet zone around the symbol (the QR spec minimum is 4). */
export const QR_QUIET_ZONE = 4;

export type QrMatrix = {
  /** Symbol size in modules, excluding the quiet zone. */
  size: number;
  isDark(row: number, col: number): boolean;
};

/** Encodes `payload` with error-correction level M. */
export function createQrMatrix(payload: string): QrMatrix {
  const qr = create(payload, { errorCorrectionLevel: 'M' });
  const { size } = qr.modules;
  return { size, isDark: (row, col) => Boolean(qr.modules.get(row, col)) };
}

/**
 * One SVG path for all dark modules, offset by the quiet zone. Horizontal runs are merged to keep
 * the path short. The viewBox is `0 0 total total` where total = size + 2 * quiet zone.
 */
export function qrPathData(matrix: QrMatrix, quietZone = QR_QUIET_ZONE): { d: string; total: number } {
  const parts: string[] = [];
  for (let row = 0; row < matrix.size; row++) {
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < matrix.size && matrix.isDark(row, col)) col++;
      parts.push(`M${start + quietZone} ${row + quietZone}h${col - start}v1h-${col - start}z`);
    }
  }
  return { d: parts.join(''), total: matrix.size + quietZone * 2 };
}

/** Standalone SVG markup for print HTML. Always dark modules on a white background. */
export function qrSvgMarkup(
  payload: string,
  sizeCss: string,
  dark: string,
  light: string,
  quietZone = QR_QUIET_ZONE,
): string {
  const { d, total } = qrPathData(createQrMatrix(payload), quietZone);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sizeCss}" height="${sizeCss}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="Vendor verification QR code">` +
    `<rect width="${total}" height="${total}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`
  );
}
