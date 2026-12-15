/**
 * Cleaners screen (native Jest project): list, filters, add / edit with validation, deactivate with
 * the ending-assignments warning, reactivate, and the data states (AC-5 to AC-9 portal parts, AC-38).
 * Synthetic fixture names only.
 */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, sweeperService, SweepersError } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakeSweeperService } from '../../../../../jest/fakes';
import { deactivateMessage } from '../CleanersScreen';
import { assignmentSummary, cleanerAssignments, NO_ASSIGNMENT_TEXT } from '../cleaner-summary';

// The Street Sweepers module is hidden by default (`@/constants/modules`); this suite tests it switched on.
jest.mock('@/constants/modules', () => ({
  MODULE_ENABLED: { officer: true, inspector: true, streetSweeper: true, ccto: true },
}));

jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(1440) };
});

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;

beforeEach(() => {
  fakeAuth.__reset();
  fakeSweepers.__reset();
  fakeAuth.__signInAs(TEST_STAFF.streetSweeper);
});
afterEach(() => jest.restoreAllMocks());

const ALPHA = 'CEB-SWP-2026-0001';
const CHARLIE = 'CEB-SWP-2026-0003';
const rowOf = (id: string) => within(screen.getByTestId(`cleaner-row-${id}`));
const ids = () => screen.queryAllByTestId(/^cleaner-row-/).map((el) => String(el.props.testID).replace('cleaner-row-', ''));

async function open() {
  await renderRouter(appRoutes(), { initialUrl: '/street-sweepers/cleaners' });
  expect(await screen.findByTestId(`cleaner-row-${ALPHA}`)).toBeOnTheScreen();
  // Summaries need the routes of every district.
  await waitFor(() => expect(screen.getByTestId(`cleaner-summary-${ALPHA}`)).toHaveTextContent('Route 1 · District 2 · Mon–Fri 4:00–8:00 AM'));
}

describe('list and filters', () => {
  it('shows the heading, every active cleaner with status and assignment summary, and no delete control', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Cleaners' })).toHaveProp('aria-level', 1);
    expect(ids()).toEqual([ALPHA, 'CEB-SWP-2026-0002', CHARLIE]);
    expect(rowOf(ALPHA).getByText('SAMPLE, ALPHA')).toBeOnTheScreen();
    expect(rowOf(ALPHA).getByText('Active')).toBeOnTheScreen();
    expect(screen.getByTestId(`cleaner-summary-${CHARLIE}`)).toHaveTextContent(NO_ASSIGNMENT_TEXT);
    expect(screen.getByRole('button', { name: 'Edit SAMPLE, ALPHA' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Deactivate SAMPLE, ALPHA' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();
  });

  it('filters by ID or name and by status', async () => {
    const s = fakeSweepers.__state();
    fakeSweepers.__load({ cleaners: s.cleaners.map((c) => (c.id === CHARLIE ? { ...c, status: 'inactive' as const, deactivatedAt: '2026-12-01T00:00:00Z' } : c)) });
    await open();
    expect(ids()).toEqual([ALPHA, 'CEB-SWP-2026-0002']);
    await fireEvent.press(screen.getByRole('radio', { name: 'Inactive' }));
    expect(ids()).toEqual([CHARLIE]);
    expect(rowOf(CHARLIE).getByText('Inactive')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'All' }));
    expect(ids()).toHaveLength(3);
    await fireEvent.changeText(screen.getByLabelText('Filter cleaners'), '0002');
    expect(ids()).toEqual(['CEB-SWP-2026-0002']);
    await fireEvent.changeText(screen.getByLabelText('Filter cleaners'), 'charlie sample');
    expect(ids()).toEqual([CHARLIE]);
    expect(screen.getByText('Showing 1 of 3 cleaners')).toBeOnTheScreen();
  });
});

describe('add and edit', () => {
  it('validates the name, shows the server duplicate error inline, then adds the cleaner', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Add cleaner' }));
    const dialog = within(await screen.findByTestId('cleaner-dialog'));
    expect(dialog.getByText('LAST, FIRST MIDDLE')).toBeOnTheScreen();
    await fireEvent.press(dialog.getByTestId('cleaner-save'));
    expect(dialog.getByText("Enter the cleaner's full name")).toBeOnTheScreen();
    await fireEvent.changeText(dialog.getByLabelText('Full name'), 'SAMPLE, 9');
    await fireEvent.press(dialog.getByTestId('cleaner-save'));
    expect(dialog.getByText("Use letters, spaces, and . , ' - only")).toBeOnTheScreen();
    await fireEvent.changeText(dialog.getByLabelText('Full name'), 'sample, alpha');
    await fireEvent.press(dialog.getByTestId('cleaner-save'));
    expect(await dialog.findByText('An active cleaner with this name already exists')).toBeOnTheScreen();
    expect(dialog.getByLabelText('Full name')).toHaveProp('value', 'sample, alpha');
    await fireEvent.changeText(dialog.getByLabelText('Full name'), 'SAMPLE, DELTA');
    await fireEvent.press(dialog.getByTestId('cleaner-save'));
    expect(await screen.findByText(/^SAMPLE, DELTA was added as CEB-SWP-\d{4}-\d{4}\.$/)).toBeOnTheScreen();
    expect(screen.queryByTestId('cleaner-dialog')).toBeNull();
    expect(await screen.findByText('SAMPLE, DELTA')).toBeOnTheScreen();
  });

  it('edits a name; the ID never changes', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit SAMPLE, BRAVO' }));
    const dialog = within(await screen.findByTestId('cleaner-dialog'));
    expect(dialog.getByLabelText('Full name')).toHaveProp('value', 'SAMPLE, BRAVO');
    await fireEvent.changeText(dialog.getByLabelText('Full name'), 'SAMPLE, BRAVO ECHO');
    await fireEvent.press(dialog.getByTestId('cleaner-save'));
    expect(await screen.findByText('SAMPLE, BRAVO ECHO was saved.')).toBeOnTheScreen();
    expect(await rowOf('CEB-SWP-2026-0002').findByText('SAMPLE, BRAVO ECHO')).toBeOnTheScreen();
  });
});

describe('deactivate and reactivate (D6)', () => {
  it('warns that active assignments end, ends them, and can reactivate', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Deactivate SAMPLE, ALPHA' }));
    expect(
      screen.getByText(
        'Deactivate SAMPLE, ALPHA? Their 1 active assignment will end now and those routes will show as unassigned. The record is kept and can be reactivated.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('deactivate-dialog-confirm'));
    expect(await screen.findByText('SAMPLE, ALPHA was deactivated. 1 assignment ended.')).toBeOnTheScreen();
    expect(fakeSweepers.__state().assignments.find((a) => a.id === 'a-1')?.status).toBe('ended');
    await waitFor(() => expect(ids()).not.toContain(ALPHA));

    await fireEvent.press(screen.getByRole('radio', { name: 'Inactive' }));
    expect(await screen.findByTestId(`cleaner-row-${ALPHA}`)).toBeOnTheScreen();
    expect(screen.getByTestId(`cleaner-summary-${ALPHA}`)).toHaveTextContent(NO_ASSIGNMENT_TEXT);
    await fireEvent.press(screen.getByRole('button', { name: 'Reactivate SAMPLE, ALPHA' }));
    expect(await screen.findByText('SAMPLE, ALPHA was reactivated. Assign their routes again on the Route Map.')).toBeOnTheScreen();
    expect(fakeSweepers.__state().cleaners.find((c) => c.id === ALPHA)?.status).toBe('active');
  });

  it('builds the message for 0, 1 and many assignments', () => {
    expect(deactivateMessage('N', 0)).toBe('Deactivate N? They have no active assignments. The record is kept and can be reactivated.');
    expect(deactivateMessage('N', 2)).toContain('Their 2 active assignments will end now');
  });
});

describe('data states', () => {
  it('error with Retry, then rows', async () => {
    fakeSweepers.__setFailure(new SweepersError('network'));
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers/cleaners' });
    expect(await screen.findByText('The cleaners could not be loaded.')).toBeOnTheScreen();
    fakeSweepers.__setFailure(null);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId(`cleaner-row-${ALPHA}`)).toBeOnTheScreen();
  });

  it('empty list', async () => {
    fakeSweepers.__load({ cleaners: [], assignments: [] });
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers/cleaners' });
    expect(await screen.findByText('No cleaners yet. Add the first one.')).toBeOnTheScreen();
  });
});

describe('cleaner-summary', () => {
  const routes = new Map([
    ['r1', { number: 1 }],
    ['r2', { number: 2 }],
  ]);
  const districts = new Map([['d', { name: 'District 2' }]]);
  const base = { cleanerId: 'c', districtId: 'd', daysOfWeek: [1, 2, 3, 4, 5] as const, startMinute: 240, endMinute: 480, startDate: '2026-12-01', endDate: null, status: 'active' as const };
  const now = new Date('2026-12-06T21:00:00Z');

  it('sorts live assignments and summarizes "+N more"', () => {
    const list = [
      { ...base, id: 'b', routeId: 'r2' },
      { ...base, id: 'a', routeId: 'r1' },
      { ...base, id: 'x', routeId: 'r1', status: 'ended' as const },
      { ...base, id: 'y', routeId: 'r1', endDate: '2026-12-01' },
      { ...base, id: 'z', routeId: 'r1', cleanerId: 'other' },
    ];
    const live = cleanerAssignments('c', list, routes, districts, now);
    expect(live.map((a) => a.id)).toEqual(['a', 'b']);
    expect(assignmentSummary(live, routes, districts)).toEqual({ text: 'Route 1 · District 2 · Mon–Fri 4:00–8:00 AM', more: '+1 more' });
    expect(assignmentSummary([], routes, districts)).toEqual({ text: NO_ASSIGNMENT_TEXT, more: null });
  });

  // SSV2-UI-2: an all-day shift is not "12:00 AM–12:00 AM".
  it('summarizes a 0–1440 shift as all day', () => {
    const allDay = { ...base, id: 'a', routeId: 'r1', daysOfWeek: [1, 2, 3, 4, 5, 6, 7] as const, startMinute: 0, endMinute: 1440 };
    expect(assignmentSummary([allDay], routes, districts).text).toBe('Route 1 · District 2 · Every day, all day');
    const toMidnight = { ...base, id: 'b', routeId: 'r2', startMinute: 1200, endMinute: 1440 };
    expect(assignmentSummary([toMidnight], routes, districts).text).toBe('Route 2 · District 2 · Mon–Fri 8:00 PM–12:00 midnight');
  });
});
