/**
 * Activation panel modes (feature portal-admin-activation): AC-1 to AC-6, AC-8 to AC-10.
 * Web mode (portal accounts): link only. Verifier mode: QR + link (unchanged). Both: QR + link + one-use note.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { clipboardService, shareService, type AccountRole } from '@/services';
import { ACCOUNT_ROLES } from '@/services/auth';

import type { FakeClipboard, FakeShare } from '../../../../../jest/fakes';
import {
  ActivationPanel,
  BOTH_INTRO,
  BOTH_ONE_USE_TEXT,
  COPY_FAILED_TEXT,
  NO_APP_QR_TEXT,
  NO_ORIGIN_TEXT,
  SHARE_FAILED_TEXT,
  SHARE_TITLE,
  SHOWN_ONCE_TEXT,
  VERIFIER_INTRO,
  WEB_INTRO,
} from '../ActivationPanel';

// Expose the encoded payload (the real QrCode draws an SVG path from it).
jest.mock('@packages/ui/QrCode', () => {
  const { View } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('@packages/ui/QrCode'),
    QrCode: (p: { payload: string; size: number; accessibilityLabel?: string; testID?: string }) => (
      <View testID={p.testID} accessible accessibilityRole="image" accessibilityLabel={p.accessibilityLabel} payload={p.payload} width={p.size} />
    ),
  };
});

const ORIGIN = 'https://portal.example.test';
const TOKEN = 'fakeTokenPanel'.padEnd(43, 'x');
const URL = `${ORIGIN}/activate#token=${TOKEN}`;
const ACTIVATION = { token: TOKEN, expiresAt: '2026-12-08T02:00:00.000Z' };
const NAME = 'QA Person';
const EMAIL = 'qa.person@example.test';

const fakeClipboard = clipboardService as FakeClipboard;
const fakeShare = shareService as FakeShare;

beforeEach(() => {
  fakeClipboard.__reset();
  fakeShare.__reset();
  jest.clearAllMocks();
});

function renderPanel(roles: readonly AccountRole[], origin: string | null = ORIGIN) {
  return render(<ActivationPanel name={NAME} email={EMAIL} roles={roles} activation={ACTIVATION} origin={origin} />);
}

function expectWebMode() {
  expect(screen.getByTestId('activation-intro')).toHaveTextContent(WEB_INTRO(NAME, EMAIL));
  expect(screen.queryByTestId('activation-qr')).toBeNull();
  expect(screen.getByTestId('activation-link')).toHaveTextContent(URL);
  expect(screen.getByTestId('copy-activation-link')).toHaveTextContent('Copy link');
  expect(screen.getByTestId('activation-valid-until')).toHaveTextContent(/^Valid until .+ \(Asia\/Manila\)$/);
  expect(screen.getByText(SHOWN_ONCE_TEXT)).toBeOnTheScreen();
  expect(screen.queryByTestId('activation-one-use')).toBeNull();
  expect(screen.queryByText(/Verifier|PIN/)).toBeNull();
}

describe('web mode: portal accounts get a link and no QR code', () => {
  it('Admin + Officer (AC-1)', async () => {
    await renderPanel(['officer', 'admin']);
    expectWebMode();
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(
      `Send this link to ${NAME}. They open it in a web browser, create a password and confirm it, then sign in with ${EMAIL}.`,
    );
  });

  it('Super Admin, although the stored roles include inspector (AC-2)', async () => {
    await renderPanel([...ACCOUNT_ROLES]);
    expectWebMode();
  });

  it('Officer only (AC-3), Admin only, and CCTO only', async () => {
    for (const roles of [['officer'], ['admin'], ['ccto']] as AccountRole[][]) {
      const r = await renderPanel(roles);
      expectWebMode();
      await r.unmount();
    }
  });

  it('Copy link is the primary action (AC-1)', async () => {
    await renderPanel(['admin']);
    // The primary Button fills with the primary colour; secondary is outlined.
    const web = screen.getByTestId('copy-activation-link');
    const webStyle = JSON.stringify(web.props.style);
    await screen.unmount();
    await renderPanel(['inspector']);
    const verifierStyle = JSON.stringify(screen.getByTestId('copy-activation-link').props.style);
    expect(webStyle).not.toEqual(verifierStyle);
  });
});

describe('verifier mode: unchanged (AC-4)', () => {
  it('Inspector only: the current text, a 240 px QR of the link, Copy link, valid until, single-use', async () => {
    await renderPanel(['inspector']);
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(
      `In the CityPass Verifier app, ${NAME} scans this QR code and creates a 6-digit PIN. On a computer, they open the link and set a password.`,
    );
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(VERIFIER_INTRO(NAME));
    const qr = screen.getByRole('image', { name: `Activation QR code for ${NAME}` });
    expect(qr).toHaveProp('payload', URL);
    expect(qr).toHaveProp('width', 240);
    expect(screen.getByTestId('activation-link')).toHaveTextContent(URL);
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeOnTheScreen();
    expect(screen.getByTestId('activation-valid-until')).toHaveTextContent(/^Valid until .+ \(Asia\/Manila\)$/);
    expect(screen.getByText(SHOWN_ONCE_TEXT)).toBeOnTheScreen();
    expect(screen.queryByTestId('activation-one-use')).toBeNull();
  });

  it('a street-sweeper-only account is a Verifier account, with no "Street Sweeper" text (AC-6)', async () => {
    await renderPanel(['streetSweeper']);
    expect(screen.getByTestId('activation-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(VERIFIER_INTRO(NAME));
    expect(screen.queryByText(/Street Sweeper/)).toBeNull();
  });
});

describe('both mode (AC-5)', () => {
  it.each([
    [['inspector', 'officer']],
    [['inspector', 'admin']],
  ] as AccountRole[][][])('%p: both intro, QR, link and the one-use banner', async (roles) => {
    await renderPanel(roles);
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(BOTH_INTRO(NAME, EMAIL));
    expect(screen.getByRole('image', { name: `Activation QR code for ${NAME}` })).toHaveProp('payload', URL);
    expect(screen.getByTestId('activation-link')).toHaveTextContent(URL);
    expect(screen.getByTestId('activation-one-use')).toHaveTextContent(BOTH_ONE_USE_TEXT);
    expect(BOTH_ONE_USE_TEXT).toBe(
      'The link works once: for a phone PIN or a web password, not both. Regenerate the activation to set up the other.',
    );
    expect(screen.getByText(SHOWN_ONCE_TEXT)).toBeOnTheScreen();
  });
});

describe('copy (AC-8)', () => {
  it.each([[['admin']], [['inspector']], [['inspector', 'officer']]] as AccountRole[][][])(
    '%p: copies exactly the URL and reads "Copied" for about 2.5 s',
    async (roles) => {
      jest.useFakeTimers();
      try {
        await renderPanel(roles);
        await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
        expect(fakeClipboard.copy).toHaveBeenCalledWith(URL);
        expect(fakeClipboard.copied).toEqual([URL]);
        expect(await screen.findByRole('button', { name: 'Copied' })).toBeOnTheScreen();
        await act(async () => {
          jest.advanceTimersByTime(2400);
        });
        expect(screen.getByRole('button', { name: 'Copied' })).toBeOnTheScreen();
        await act(async () => {
          jest.advanceTimersByTime(200);
        });
        expect(screen.getByRole('button', { name: 'Copy link' })).toBeOnTheScreen();
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it('a refused copy shows the fallback message', async () => {
    (fakeClipboard.copy as jest.Mock).mockResolvedValueOnce(false);
    await renderPanel(['admin']);
    await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(COPY_FAILED_TEXT);
    expect(COPY_FAILED_TEXT).toBe('Could not copy. Select the link and copy it.');
  });
});

describe('share (AC-9)', () => {
  it('no "Share link" button where sharing is not supported', async () => {
    await renderPanel(['admin']);
    expect(fakeShare.canShare).toHaveBeenCalledWith(URL);
    expect(screen.queryByRole('button', { name: 'Share link' })).toBeNull();
  });

  it.each([[['admin']], [['inspector']], [['inspector', 'officer']]] as AccountRole[][][])(
    '%p: shares the displayed URL with the title and text',
    async (roles) => {
      fakeShare.__setSupported(true);
      await renderPanel(roles);
      await fireEvent.press(screen.getByRole('button', { name: 'Share link' }));
      expect(fakeShare.shared).toHaveLength(1);
      expect(fakeShare.shared[0].url).toBe(URL);
      expect(fakeShare.shared[0].title).toBe(SHARE_TITLE);
      expect(SHARE_TITLE).toBe('CityPass account activation');
      expect(fakeShare.shared[0].text).toMatch(
        new RegExp(`^Activate your CityPass account \\(${EMAIL.replace(/\./g, '\\.')}\\)\\. The link works once and expires .+ \\(Asia/Manila\\)\\.$`),
      );
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it('a cancelled share shows nothing', async () => {
    fakeShare.__setSupported(true);
    fakeShare.__resultNext('cancelled');
    await renderPanel(['admin']);
    await fireEvent.press(screen.getByRole('button', { name: 'Share link' }));
    expect(fakeShare.share).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(SHARE_FAILED_TEXT)).toBeNull();
  });

  it('a failed share says to copy instead; a later success clears it', async () => {
    fakeShare.__setSupported(true);
    fakeShare.__resultNext('failed');
    await renderPanel(['admin']);
    await fireEvent.press(screen.getByRole('button', { name: 'Share link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not share. Copy the link instead.');
    await fireEvent.press(screen.getByRole('button', { name: 'Share link' }));
    expect(screen.queryByText(SHARE_FAILED_TEXT)).toBeNull();
  });
});

describe('no origin (AC-10)', () => {
  it.each([[['admin']], [['inspector']], [['inspector', 'officer']]] as AccountRole[][][])(
    '%p: only the no-origin banner',
    async (roles) => {
      await renderPanel(roles, null);
      expect(screen.getByTestId('activation-no-origin')).toHaveTextContent(NO_ORIGIN_TEXT);
      expect(screen.queryByTestId('activation-panel')).toBeNull();
      expect(screen.queryByTestId('activation-link')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Share link' })).toBeNull();
    },
  );
});

describe('Credit Investigation Location and the no-app-QR note (ci-location-role AC19)', () => {
  it('ciLocation only: the QR and the Verifier intro; no note', async () => {
    await renderPanel(['ciLocation']);
    expect(screen.getByTestId('activation-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(VERIFIER_INTRO(NAME));
    expect(screen.queryByTestId('activation-no-app-qr')).toBeNull();
  });

  it('ciLocation + officer: the QR and the both intro', async () => {
    await renderPanel(['ciLocation', 'officer']);
    expect(screen.getByTestId('activation-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('activation-intro')).toHaveTextContent(BOTH_INTRO(NAME, EMAIL));
    expect(screen.queryByTestId('activation-no-app-qr')).toBeNull();
  });

  it('officer only and admin + officer: no QR, the link, and the no-app-QR note', async () => {
    for (const roles of [['officer'], ['admin', 'officer']] as AccountRole[][]) {
      const r = await renderPanel(roles);
      expect(screen.queryByTestId('activation-qr')).toBeNull();
      expect(screen.getByTestId('activation-link')).toHaveTextContent(URL);
      expect(screen.getByTestId('activation-no-app-qr')).toHaveTextContent(NO_APP_QR_TEXT);
      await r.unmount();
    }
    expect(NO_APP_QR_TEXT).toBe(
      'No app QR code: the CityPass app is for Inspector and Credit Investigation Location accounts. This link sets a web portal password.',
    );
  });

  it('an expanded Super Admin: no QR and no note', async () => {
    await renderPanel([...ACCOUNT_ROLES]);
    expect(screen.queryByTestId('activation-qr')).toBeNull();
    expect(screen.queryByTestId('activation-no-app-qr')).toBeNull();
  });
});
