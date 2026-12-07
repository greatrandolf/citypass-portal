import QRCode from 'qrcode';

import { createQrMatrix, qrPathData, qrSvgMarkup, QR_QUIET_ZONE } from '@packages/ui/QrCode';

/** Shape and length of a real signed pass token (`CP1.<payload>.<Ed25519 signature>`); not a valid signature. */
const TOKEN =
  'CP1.eyJ2IjoxLCJraWQiOiJBQkNERUZHSElKS0xNTk9QIiwidCI6InZlbmRvciIsImlkIjoiQ0VCLVZORC0yMDI2LTA0MTgiLCJleHAiOiIyMDI3LTExLTI0IiwiaWF0IjoxNzY0MDAwMDAwfQ.' +
  'c2lnbmF0dXJlLXBsYWNlaG9sZGVyLXNpZ25hdHVyZS1wbGFjZWhvbGRlci1zaWduYXR1cmUtcGxhY2Vob2xkZXItMTIzNA';

describe('QR matrix (AC22′)', () => {
  it('matches the reference qrcode encoder module-for-module for a signed token (level M)', () => {
    const reference = QRCode.create(TOKEN, { errorCorrectionLevel: 'M' });
    const matrix = createQrMatrix(TOKEN);
    expect(matrix.size).toBe(reference.modules.size);
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        expect(matrix.isDark(r, c)).toBe(Boolean(reference.modules.get(r, c)));
      }
    }
  });

  it('adds a 4-module quiet zone and draws dark on white in SVG', () => {
    const matrix = createQrMatrix(TOKEN);
    const { d, total } = qrPathData(matrix);
    expect(total).toBe(matrix.size + 2 * QR_QUIET_ZONE);
    // Top-left finder pattern starts at the quiet-zone offset.
    expect(d.startsWith(`M${QR_QUIET_ZONE} ${QR_QUIET_ZONE}h7`)).toBe(true);
    const svg = qrSvgMarkup(TOKEN, '19mm', '#000000', '#FFFFFF');
    expect(svg).toContain('fill="#FFFFFF"');
    expect(svg).toContain('fill="#000000"');
  });

  it('a link code with a 1-module border prints its squares larger than a plain code with 4 (qr-public-page AC6)', () => {
    const viewBox = (svg: string) => Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)?.[1]);
    const link = `https://citypass-portal.expo.app/v#${TOKEN}`;
    expect(link).toHaveLength(TOKEN.length + 35);
    expect(createQrMatrix(link).size).toBe(65);
    expect(viewBox(qrSvgMarkup(link, '16mm', '#000000', '#FFFFFF', 1))).toBe(67);
    expect(viewBox(qrSvgMarkup(TOKEN, '16mm', '#000000', '#FFFFFF'))).toBe(69);
  });
});
