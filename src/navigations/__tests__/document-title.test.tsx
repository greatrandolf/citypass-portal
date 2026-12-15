import type { ReactElement, ReactNode } from 'react';
import { Platform } from 'react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { authService } from '@/services';

import { appRoutes } from '../../../jest/app-routes';
import { TEST_OFFICER, TEST_OFFICER_PASSWORD } from '../../../jest/fakes';

// BUG-3 (AC38): document.title was empty on every web screen. `expo-router/head` writes the
// <title> on web; here it records the latest title it was given.
let mockTitle: string | undefined;
jest.mock('expo-router/head', () => {
  const Head = ({ children }: { children?: ReactNode }) => {
    const el = children as ReactElement<{ children?: ReactNode }> | undefined;
    if (el && el.type === 'title') mockTitle = String(el.props.children);
    return null;
  };
  return { __esModule: true, default: Head, Head };
});

const demo = { ...TEST_OFFICER, password: TEST_OFFICER_PASSWORD };

beforeEach(() => {
  mockTitle = undefined;
  jest.replaceProperty(Platform, 'OS', 'web');
});
afterEach(() => jest.restoreAllMocks());

describe('web document titles', () => {
  it('login: "Sign in — CityPass Cebu"', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/login' });
    await screen.findByRole('button', { name: 'Sign in' });
    await waitFor(() => expect(mockTitle).toBe('Sign in — CityPass Cebu'));
  });

  describe('signed in', () => {
    beforeEach(async () => {
      await authService.signIn(demo.username, demo.password);
    });

    it('vendors: "Vendor Registration — CityPass Cebu"', async () => {
      await renderRouter(appRoutes(), { initialUrl: '/vendors' });
      await screen.findByText('Vendor Registration & ID Issuance');
      await waitFor(() => expect(mockTitle).toBe('Vendor Registration — CityPass Cebu'));
    });

    it('vendor pass: "<name> — Pass — CityPass Cebu"', async () => {
      await renderRouter(appRoutes(), { initialUrl: '/vendors/CEB-VND-2026-0003' });
      await screen.findByRole('button', { name: 'Print ID Card' });
      await waitFor(() => expect(mockTitle).toBe('Charlie Testvendor — Pass — CityPass Cebu'));
    });

    it('unknown vendor: "Vendor not found — CityPass Cebu"', async () => {
      await renderRouter(appRoutes(), { initialUrl: '/vendors/CEB-VND-2026-9999' });
      await screen.findByText('Vendor not found');
      await waitFor(() => expect(mockTitle).toBe('Vendor not found — CityPass Cebu'));
    });

    it('inspection reports: "Inspection Reports — CityPass Cebu"', async () => {
      await renderRouter(appRoutes(), { initialUrl: '/vendors/reports' });
      await screen.findByRole('header', { name: 'Inspection Reports' });
      await waitFor(() => expect(mockTitle).toBe('Inspection Reports — CityPass Cebu'));
    });

    it('report detail: "<result> — Report — CityPass Cebu"', async () => {
      await renderRouter(appRoutes(), { initialUrl: '/vendors/reports/rpt0001' });
      await screen.findByTestId('report-summary');
      await waitFor(() => expect(mockTitle).toBe('Fake ID Card — Report — CityPass Cebu'));
    });

    it('settings: "Settings — CityPass Cebu"', async () => {
      await renderRouter(appRoutes(), { initialUrl: '/settings' });
      await screen.findByText('Appearance');
      await waitFor(() => expect(mockTitle).toBe('Settings — CityPass Cebu'));
    });
  });
});
