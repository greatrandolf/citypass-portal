import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { Colors } from '@/constants/theme';

import { svgA11yProps } from '../svg-a11y';
import { createQrMatrix, qrPathData, QR_QUIET_ZONE } from './qr-matrix';
import { styles } from './styles';

export type QrCodeProps = {
  /** Text to encode. */
  payload: string;
  size: number;
  /** White border inside the code, in modules. Less than 4 only where the code sits on a white tile. */
  quietZone?: number;
  accessibilityLabel?: string;
  testID?: string;
};

/** A scannable QR code: dark modules on white with a 4-module quiet zone by default, in every theme. */
export function QrCode({
  payload,
  size,
  quietZone = QR_QUIET_ZONE,
  accessibilityLabel = 'Vendor verification QR code',
  testID,
}: QrCodeProps) {
  const { d, total } = useMemo(() => qrPathData(createQrMatrix(payload), quietZone), [payload, quietZone]);
  const { qrDark, qrLight } = Colors.light;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      {...svgA11yProps(accessibilityLabel, testID)}
      style={styles.root}>
      <Rect x={0} y={0} width={total} height={total} fill={qrLight} />
      <Path d={d} fill={qrDark} />
    </Svg>
  );
}
