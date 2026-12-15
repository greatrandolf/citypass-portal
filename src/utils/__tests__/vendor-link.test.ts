/** qr-public-page AC4/AC5: what a vendor's QR encodes. */
import { vendorLinkOrigin, vendorQrPayload } from '@/utils/vendor-link';

const TOKEN = 'CP1.eyJpZCI6IkNFQi1WTkQtMjAyNi0wNDE4In0.c2lnbmF0dXJl';
const set = (origin: string | undefined) => {
  if (origin === undefined) delete process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN;
  else process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN = origin;
};
afterEach(() => set(undefined));

describe('vendorQrPayload', () => {
  it('is the plain token while the setting is unset (the test default)', () => {
    expect(process.env.EXPO_PUBLIC_VENDOR_LINK_ORIGIN).toBeUndefined();
    expect(vendorQrPayload(TOKEN)).toBe(TOKEN);
  });

  it.each([
    '',
    '  ',
    'cebucitypass.com',
    'http://cebucitypass.com',
    'https://localhost',
    'https://portal.localhost',
    'https://localhost:8091',
    'https://127.0.0.1',
    'https://cebucitypass.com:8443',
    'https://cebucitypass.com/portal',
    'https://cebucitypass.com//',
    'https://cebucitypass.com?x=1',
    'https://cebucitypass.com#x',
    'https://user@cebucitypass.com',
    'https://cebucitypass.com https://other.test',
  ])('is the plain token for the invalid setting %p', (origin) => {
    set(origin);
    expect(vendorLinkOrigin()).toBeNull();
    expect(vendorQrPayload(TOKEN)).toBe(TOKEN);
  });

  it.each(['https://cebucitypass.com', 'https://cebucitypass.com/', ' https://cebucitypass.com '])(
    'is a link for %p',
    (origin) => {
      set(origin);
      expect(vendorQrPayload(TOKEN)).toBe(`https://cebucitypass.com/v#${TOKEN}`);
    },
  );
});

/** qr-link-web-app (2026-12-09): new prod cards link to Firebase Hosting; earlier cards keep expo.app. */
describe('production QR link address', () => {
  // Plain file reads: the build loads these with `node --env-file` (export:web:*) or Expo's dotenv.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { readFileSync } = require('fs') as typeof import('fs');
  const { join } = require('path') as typeof import('path');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const origin = (file: string) =>
    /^EXPO_PUBLIC_VENDOR_LINK_ORIGIN=(.*)$/m.exec(readFileSync(join(__dirname, '../../..', file), 'utf8'))?.[1].trim();

  it.each(['env/prod.env', '.env.production'])('%s prints https://cebu.citypass.ph (qr-link-cebu-domain)', (file) => {
    expect(origin(file)).toBe('https://cebu.citypass.ph');
    set(origin(file));
    expect(vendorQrPayload(TOKEN)).toBe(`https://cebu.citypass.ph/v#${TOKEN}`);
  });

  it('staging still prints its own address', () => {
    expect(origin('env/staging.env')).toBe('https://citypass-staging.web.app');
  });
});
