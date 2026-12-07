/** qr-public-page AC12/AC13: the states of the public page. Synthetic data only. */
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { authService, publicPassService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakePublicPassService } from '../../../../../jest/fakes';
import { NOT_FOUND_TEXT } from '..';

const fakeAuth = authService as FakeAuthService;
const fakePasses = publicPassService as FakePublicPassService;
const TOKEN = 'CP1.payload-a.signature';
const PHOTO = 'data:image/jpeg;base64,/9j/AAAA';

beforeEach(() => {
  fakeAuth.__reset();
  fakePasses.__reset();
});

const open = (token = TOKEN) => renderRouter(appRoutes(), { initialUrl: `/v#${token}` });

describe('PublicPassScreen', () => {
  it.each([
    ['signed out', () => undefined],
    ['signed in', () => fakeAuth.__signInAs(TEST_STAFF.officer)],
  ])('%s: shows the card details, photo and status, and does not redirect', async (_label, prepare) => {
    prepare();
    fakePasses.__add(TOKEN, { photo: PHOTO });
    const r = await open();
    expect(await screen.findByRole('header', { name: 'Alpha Testvendor' })).toBeOnTheScreen();
    for (const text of ['CEB-VND-2026-0418', 'TEST VENDORS ASSOCIATION', 'DRY GOODS', 'Nov 24, 2027', 'Valid ID']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByLabelText('Photo of Alpha Testvendor')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/v');
    expect(fakePasses.__opened).toEqual([TOKEN]);
  });

  it.each([
    ['valid', 'Valid ID'],
    ['expired', 'Expired ID'],
    ['revoked', 'Revoked ID'],
  ] as const)('%s is said in words', async (status, title) => {
    fakePasses.__add(TOKEN, { status });
    await open();
    expect(await screen.findByText(title)).toBeOnTheScreen();
  });

  it('shows initials without a photo', async () => {
    fakePasses.__add(TOKEN);
    await open();
    expect(await screen.findByLabelText('Alpha Testvendor (no photo)')).toBeOnTheScreen();
  });

  it('shows the loading state while the pass loads', async () => {
    jest.spyOn(publicPassService, 'open').mockReturnValueOnce(new Promise(() => undefined));
    await open();
    expect(await screen.findByLabelText('Loading vendor details')).toBeOnTheScreen();
  });

  it('an unknown or replaced code, and a link without one, say so', async () => {
    await open('CP1.old.signature');
    expect(await screen.findByText(NOT_FOUND_TEXT)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('a link without a code makes no call', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/v' });
    expect(await screen.findByText(NOT_FOUND_TEXT)).toBeOnTheScreen();
    expect(fakePasses.__opened).toEqual([]);
  });

  it('any other problem offers Try again, which loads the pass', async () => {
    fakePasses.__add(TOKEN);
    fakePasses.__failNext(new Error('offline'));
    await open();
    expect(await screen.findByTestId('public-pass-error')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Alpha Testvendor')).toBeOnTheScreen();
    expect(screen.queryByTestId('public-pass-error')).toBeNull();
  });
});
