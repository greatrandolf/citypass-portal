/**
 * `qrcode`'s main entry pulls in Node-only renderers (PNG via zlib/fs), which break native
 * Metro bundles. We import the pure-JS encoder core directly; it has the same `create` API.
 */
declare module 'qrcode/lib/core/qrcode' {
  import type { QRCode, QRCodeOptions } from 'qrcode';

  export function create(text: string, options?: QRCodeOptions): QRCode;
}
