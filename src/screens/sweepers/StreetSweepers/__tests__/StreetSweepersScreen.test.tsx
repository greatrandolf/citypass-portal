/**
 * Street Sweepers map screen (native Jest project): AC-20, AC-24, AC-25, AC-33, AC-34, AC-35, AC-38.
 * The map is a stub that shows what it receives (the native project would render the fallback
 * anyway) except in the fallback test. Synthetic fixture data through the fake sweeper service; the
 * clock is fixed (Manila is UTC+8, so 2026-12-06T21:00Z is Monday 2026-12-07 05:00 in Manila).
 */
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Pressable, Text, View } from 'react-native';

import { MapTokens } from '@/constants/theme';
import { authService, sweeperService, SweepersError, type LastCheckIn } from '@/services';
import { routeColor } from '@/utils/route-color';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakeSweeperService } from '../../../../../jest/fakes';
import { FIXTURE_DISTRICT, testSquare } from '../../../../../jest/fixtures/sweepers';
import type { RouteMapProps } from '../RouteMap';

let mockWidth = 1440;
// The Street Sweepers module is hidden by default (`@/constants/modules`); this suite tests it switched on.
jest.mock('@/constants/modules', () => ({
  MODULE_ENABLED: { officer: true, inspector: true, streetSweeper: true, ccto: true },
}));

jest.mock('@packages/responsive', () => {
  const actual = jest.requireActual('@packages/responsive');
  return { ...actual, useBreakpoint: () => actual.getBreakpoints(mockWidth) };
});

// The map stub shows what it receives and can "click" a route, like the real map's onSelect.
let mockUseRealMap = false;
let mockLastMapProps: RouteMapProps | null = null;
jest.mock('../RouteMap', () => {
  const actual = jest.requireActual('../RouteMap');
  return {
    ...actual,
    RouteMap: (props: RouteMapProps) => {
      mockLastMapProps = props;
      return mockUseRealMap ? <actual.RouteMap {...props} /> : <MockMapStub {...props} />;
    },
  };
});

function MockMapStub({ selectedRouteId, routes, onSelect, height, district }: RouteMapProps) {
  return (
    <View testID="map-stub" style={{ height }}>
      <Text>{`map-district-${district.id}`}</Text>
      <Text>{`selected-route-${selectedRouteId}`}</Text>
      <Text>{`map-routes-${routes.length}`}</Text>
      {routes.map((r) => (
        <Pressable
          key={r.route.id}
          accessibilityRole="button"
          accessibilityLabel={`Map route ${r.route.number}`}
          onPress={() => onSelect(r.route.id)}
        />
      ))}
    </View>
  );
}

const fakeAuth = authService as FakeAuthService;
const fakeSweepers = sweeperService as FakeSweeperService;

/** Monday 2026-12-07, 05:00 Manila: routes 1 and 2 are in their 4–8 AM shift. */
const MON_0500 = new Date('2026-12-06T21:00:00Z');

beforeEach(() => {
  jest.useFakeTimers({ now: MON_0500, advanceTimers: true });
  mockWidth = 1440;
  mockUseRealMap = false;
  mockLastMapProps = null;
  fakeAuth.__reset();
  fakeSweepers.__reset();
  fakeAuth.__signInAs(TEST_STAFF.streetSweeper);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function open(url = '/street-sweepers') {
  const r = await renderRouter(appRoutes(), { initialUrl: url });
  expect(await screen.findByTestId('route-row-3')).toBeOnTheScreen();
  return r;
}

const row = (n: number) => screen.getByTestId(`route-row-${n}`);
const status = (n: number) => screen.getByTestId(`route-status-${n}`);
const card = () => within(screen.getByTestId('selected-route-card'));
const rosterNumbers = () =>
  screen.queryAllByTestId(/^route-row-\d+$/).map((el) => Number(String(el.props.testID).replace('route-row-', '')));
const mapRoute = (id: string) => mockLastMapProps?.routes.find((r) => r.route.id === id);

const checkIn = (assignmentId: string, cleanerId: string, at: string): LastCheckIn => ({
  checkInId: '00000000-0000-4000-8000-000000000001',
  assignmentId,
  cleanerId,
  occurrenceDate: '2026-12-07',
  occurrenceEnd: '2026-12-07T00:00:00.000Z',
  at,
});

describe('header, chips and roster (AC-33, AC-24)', () => {
  it('shows the district title, chips, caption and one row per route with its cleaner and status', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'District 2 Cleaners — Route Assignment' })).toHaveProp('aria-level', 1);
    expect(screen.getByText('2 Active Cleaners')).toBeOnTheScreen();
    expect(screen.getByText('0 of 3 routes checked in')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Route colours appear only while a shift has a verified check-in. Gray routes are unassigned, off shift, or awaiting check-in.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Refresh status' })).toBeOnTheScreen();
    expect(rosterNumbers()).toEqual([1, 2, 3]);
    expect(within(row(1)).getByText('Fuente Test')).toBeOnTheScreen();
    expect(within(row(1)).getByText('SAMPLE, ALPHA')).toBeOnTheScreen();
    expect(status(1)).toHaveTextContent('Awaiting check-in');
    expect(within(row(2)).getByText('SAMPLE, BRAVO')).toBeOnTheScreen();
    expect(within(row(3)).getByText('No cleaner assigned')).toBeOnTheScreen();
    expect(status(3)).toHaveTextContent('Unassigned');
    expect(screen.getByText('map-routes-3')).toBeOnTheScreen();
  });

  it('colours only a route whose current shift has a verified check-in', async () => {
    fakeSweepers.__setCheckIn('d2-r01', checkIn('a-1', 'CEB-SWP-2026-0001', '2026-12-06T20:12:00.000Z'));
    await open();
    expect(status(1)).toHaveTextContent('Checked in 4:12 AM');
    expect(status(2)).toHaveTextContent('Awaiting check-in');
    expect(screen.getByText('1 of 3 routes checked in')).toBeOnTheScreen();
    expect(mapRoute('d2-r01')).toMatchObject({ status: { kind: 'checked-in' }, statusText: 'Checked in 4:12 AM', color: routeColor(1) });
    expect(mapRoute('d2-r02')?.status.kind).toBe('awaiting-check-in');
    expect(mapRoute('d2-r03')?.status.kind).toBe('unassigned');
    const dot = (n: number) => screen.getByTestId(`route-dot-${n}`, { includeHiddenElements: true });
    const color = (n: number) => Object.assign({}, ...[dot(n).props.style].flat(3).filter(Boolean)).backgroundColor;
    expect(color(1)).toBe(routeColor(1));
    expect(color(2)).toBe(MapTokens.routeIdle);
    expect(color(3)).toBe(MapTokens.routeIdle);
  });

  it('a check-in for an earlier day does not colour today (per-occurrence reset)', async () => {
    fakeSweepers.__setCheckIn('d2-r01', { ...checkIn('a-1', 'CEB-SWP-2026-0001', '2026-12-03T20:12:00.000Z'), occurrenceDate: '2026-12-04' });
    await open();
    expect(status(1)).toHaveTextContent('Awaiting check-in');
  });

  it('outside shift hours every assigned route is "Off shift"', async () => {
    jest.setSystemTime(new Date('2026-12-07T02:00:00Z')); // Mon 10:00 Manila
    await open();
    expect(status(1)).toHaveTextContent('Off shift');
    expect(status(2)).toHaveTextContent('Off shift');
    expect(status(3)).toHaveTextContent('Unassigned');
  });
});

describe('live recompute (AC-25)', () => {
  it('turns a checked-in route to "Off shift" when its shift ends, without new data', async () => {
    jest.setSystemTime(new Date('2026-12-06T23:59:00Z')); // Mon 07:59 Manila
    fakeSweepers.__setCheckIn('d2-r02', checkIn('a-2', 'CEB-SWP-2026-0002', '2026-12-06T20:05:00.000Z'));
    await open();
    expect(status(2)).toHaveTextContent('Checked in 4:05 AM');
    // Later reads never resolve: only the clock changes.
    jest.spyOn(fakeSweepers, 'listRoutes').mockImplementation(() => new Promise(() => undefined));
    await act(async () => {
      jest.advanceTimersByTime(2 * 60_000);
    });
    expect(status(2)).toHaveTextContent('Off shift');
    expect(screen.getByText('0 of 3 routes checked in')).toBeOnTheScreen();
  });
});

describe('selection sync and search (AC-34)', () => {
  it('starts on route 1; roster and map selections update the card', async () => {
    await open();
    expect(row(1)).toBeSelected();
    expect(screen.getByText('selected-route-d2-r01')).toBeOnTheScreen();
    expect(card().getByRole('header', { name: 'Route #1 • Fuente Test' })).toBeOnTheScreen();
    expect(card().getByText('Test Street North')).toBeOnTheScreen();

    await fireEvent.press(row(2));
    expect(row(2)).toBeSelected();
    expect(row(1)).not.toBeSelected();
    expect(screen.getByText('selected-route-d2-r02')).toBeOnTheScreen();
    expect(card().getByText('SAMPLE, BRAVO')).toBeOnTheScreen();
    expect(card().getByText('Mon–Fri · 4:00–8:00 AM')).toBeOnTheScreen();
    expect(card().getByText('From 2026-12-01')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Map route 3' }));
    expect(row(3)).toBeSelected();
    expect(card().getByText('No cleaner is assigned to this route.')).toBeOnTheScreen();
  });

  it('search by number, label word and cleaner name filters only the roster and keeps the selection', async () => {
    await open();
    await fireEvent.press(row(2));
    const search = screen.getByLabelText('Filter routes');
    await fireEvent.changeText(search, '3');
    expect(rosterNumbers()).toEqual([3]);
    expect(screen.getByText('Showing 1 of 3 routes')).toBeOnTheScreen();
    expect(screen.getByText('map-routes-3')).toBeOnTheScreen();
    expect(card().getByRole('header', { name: 'Route #2 • Osmeña Test' })).toBeOnTheScreen();
    await fireEvent.changeText(search, 'osmena');
    expect(rosterNumbers()).toEqual([2]);
    await fireEvent.changeText(search, 'alpha');
    expect(rosterNumbers()).toEqual([1]);
    await fireEvent.changeText(search, 'zzz');
    expect(screen.getByText('No routes match “zzz”.')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Clear search' }).at(-1)!);
    expect(rosterNumbers()).toEqual([1, 2, 3]);
  });
});

describe('district selection (AC-33)', () => {
  const DISTRICT_1 = {
    id: 'district-1',
    name: 'District 1',
    outline: FIXTURE_DISTRICT.outline,
    landmarks: [],
  };
  const D1_ROUTE = { id: 'd1-r01', districtId: 'district-1', number: 1, label: 'North Test', street: '', polygon: testSquare(3), lastCheckIn: null };

  beforeEach(() => {
    const s = fakeSweepers.__state();
    fakeSweepers.__load({ districts: [...s.districts, DISTRICT_1], routes: [...s.routes, D1_ROUTE] });
  });

  it('defaults to District 2, and choosing another district updates the URL, title, map and rows', async () => {
    const r = await open();
    expect(screen.getByText('map-district-district-2')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('district-select'));
    await fireEvent.press(screen.getByTestId('district-select-option-district-1'));
    expect(await screen.findByRole('header', { name: 'District 1 Cleaners — Route Assignment' })).toBeOnTheScreen();
    expect(r.getSearchParams()).toMatchObject({ district: 'district-1' });
    expect(await screen.findByText('North Test')).toBeOnTheScreen();
    expect(rosterNumbers()).toEqual([1]);
    expect(screen.getByText('map-district-district-1')).toBeOnTheScreen();
    expect(screen.getByText('0 Active Cleaners')).toBeOnTheScreen();
  });

  it('opening ?district=district-1 (a reload) keeps that district', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers?district=district-1' });
    expect(await screen.findByRole('header', { name: 'District 1 Cleaners — Route Assignment' })).toBeOnTheScreen();
  });

  it('an unknown ?district= falls back to District 2', async () => {
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers?district=nope' });
    expect(await screen.findByRole('header', { name: 'District 2 Cleaners — Route Assignment' })).toBeOnTheScreen();
  });
});

describe('assignments (AC-20)', () => {
  async function openDialog(route: number) {
    await fireEvent.press(row(route));
    await fireEvent.press(card().getByRole('button', { name: 'Assign cleaner' }));
    return within(await screen.findByTestId('assignment-dialog'));
  }
  async function choose(field: string, option: string) {
    await fireEvent.press(screen.getByTestId(field));
    await fireEvent.press(screen.getByTestId(`${field}-option-${option}`));
  }

  it('assigns an active cleaner Mon–Fri 4–8 AM; the row shows the name and a gray status', async () => {
    await open();
    const dialog = await openDialog(3);
    expect(dialog.getByText('Times are Philippine time (Asia/Manila)')).toBeOnTheScreen();
    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
      expect(dialog.getByRole('checkbox', { name: day })).not.toBeChecked();
    }
    await choose('assignment-cleaner', 'CEB-SWP-2026-0003');
    await fireEvent.press(dialog.getByRole('button', { name: 'Mon–Fri' }));
    expect(dialog.getByRole('checkbox', { name: 'Friday' })).toBeChecked();
    expect(dialog.getByRole('checkbox', { name: 'Saturday' })).not.toBeChecked();
    await choose('assignment-start', '240');
    await choose('assignment-end', '480');
    expect(dialog.getByLabelText('Start date')).toHaveProp('value', '2026-12-07');
    await fireEvent.press(dialog.getByTestId('assignment-save'));

    expect(await screen.findByText('SAMPLE, CHARLIE was assigned to Route 3.')).toBeOnTheScreen();
    expect(screen.queryByTestId('assignment-dialog')).toBeNull();
    expect(await card().findByText('SAMPLE, CHARLIE')).toBeOnTheScreen();
    expect(card().getByText('Mon–Fri · 4:00–8:00 AM')).toBeOnTheScreen();
    expect(within(row(3)).getByText('SAMPLE, CHARLIE')).toBeOnTheScreen();
    expect(status(3)).toHaveTextContent('Awaiting check-in');
    expect(mapRoute('d2-r03')?.status.kind).toBe('awaiting-check-in');
    expect(screen.getByText('3 Active Cleaners')).toBeOnTheScreen();
  });

  // SSV2-UI-2: the End picker's last option and an all-day shift read as the end of the day.
  it('labels an end of 24:00 "12:00 midnight" and shows a 0–1440 shift as "All day"', async () => {
    await open();
    const dialog = await openDialog(3);
    await choose('assignment-cleaner', 'CEB-SWP-2026-0003');
    await fireEvent.press(screen.getByTestId('assignment-start'));
    expect(screen.getByTestId('assignment-start-option-0')).toHaveTextContent('12:00 AM');
    await fireEvent.press(screen.getByTestId('assignment-start-option-0'));
    await fireEvent.press(screen.getByTestId('assignment-end'));
    expect(screen.getByTestId('assignment-end-option-1440')).toHaveTextContent('12:00 midnight');
    await fireEvent.press(screen.getByTestId('assignment-end-option-1440'));
    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
      await fireEvent.press(dialog.getByRole('checkbox', { name: day }));
    }
    await fireEvent.press(dialog.getByTestId('assignment-save'));
    expect(await screen.findByText('SAMPLE, CHARLIE was assigned to Route 3.')).toBeOnTheScreen();
    expect(await card().findByText('Every day · All day')).toBeOnTheScreen();
  });

  it('shows the form errors, then the cleaner and route conflict messages inline', async () => {
    await open();
    let dialog = await openDialog(3);
    await fireEvent.press(dialog.getByTestId('assignment-save'));
    // The placeholder and the error share the text; the error is the alert.
    expect(dialog.getAllByText('Choose a cleaner')).toHaveLength(2);
    expect(dialog.getByText('Choose at least one day')).toBeOnTheScreen();

    await choose('assignment-cleaner', 'CEB-SWP-2026-0001');
    await fireEvent.press(dialog.getByRole('checkbox', { name: 'Wednesday' }));
    await choose('assignment-start', '420');
    await choose('assignment-end', '540');
    await fireEvent.press(dialog.getByTestId('assignment-save'));
    expect(await dialog.findByText('This cleaner already has an assignment at that time.')).toBeOnTheScreen();
    await fireEvent.press(dialog.getByRole('button', { name: 'Cancel' }));

    dialog = await openDialog(1);
    await choose('assignment-cleaner', 'CEB-SWP-2026-0003');
    await fireEvent.press(dialog.getByRole('checkbox', { name: 'Monday' }));
    await choose('assignment-start', '360');
    await choose('assignment-end', '540');
    await fireEvent.press(dialog.getByTestId('assignment-save'));
    expect(await dialog.findByText('This route already has an assignment at that time.')).toBeOnTheScreen();
  });

  it('offers only active cleaners', async () => {
    const s = fakeSweepers.__state();
    fakeSweepers.__load({ cleaners: s.cleaners.map((c) => (c.id.endsWith('0003') ? { ...c, status: 'inactive' as const } : c)) });
    await open();
    await openDialog(3);
    await fireEvent.press(screen.getByTestId('assignment-cleaner'));
    expect(screen.getByTestId('assignment-cleaner-option-CEB-SWP-2026-0001')).toBeOnTheScreen();
    expect(screen.queryByTestId('assignment-cleaner-option-CEB-SWP-2026-0003')).toBeNull();
  });

  it('End with confirm removes the assignment; the route becomes "Unassigned"', async () => {
    await open();
    await fireEvent.press(card().getByRole('button', { name: 'End assignment of SAMPLE, ALPHA' }));
    expect(screen.getByText(/End SAMPLE, ALPHA's assignment to Route 1/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('end-dialog-confirm'));
    expect(await screen.findByText('SAMPLE, ALPHA is no longer assigned to Route 1.')).toBeOnTheScreen();
    expect(await card().findByText('No cleaner is assigned to this route.')).toBeOnTheScreen();
    expect(status(1)).toHaveTextContent('Unassigned');
    expect(fakeSweepers.__state().assignments.find((a) => a.id === 'a-1')?.status).toBe('ended');
  });

  it('keeps Print Sweeper ID and Verify QR disabled (coming soon)', async () => {
    await open();
    expect(card().getByRole('button', { name: 'Print Sweeper ID, coming soon' })).toBeDisabled();
    expect(card().getByRole('button', { name: 'Verify QR, coming soon' })).toBeDisabled();
  });
});

describe('empty and error states (AC-35)', () => {
  it('no districts: "No districts yet." with a link to Districts & Routes', async () => {
    fakeSweepers.__load({ districts: [], routes: [], assignments: [] });
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    expect(await screen.findByText('No districts yet.')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Add one in Districts & Routes' })).toHaveProp('href', '/street-sweepers/areas');
  });

  it('a district without routes shows the empty text and still renders the map', async () => {
    fakeSweepers.__load({ routes: [], assignments: [] });
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    expect(await screen.findByText('No routes in this district yet.')).toBeOnTheScreen();
    expect(screen.getByText('map-routes-0')).toBeOnTheScreen();
    expect(screen.queryByTestId('selected-route-card')).toBeNull();
  });

  it('a failing service shows the error with Retry; Retry renders the rows', async () => {
    fakeSweepers.__setFailure(new SweepersError('network'));
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    expect(await screen.findByText('The route assignments could not be loaded.')).toBeOnTheScreen();
    fakeSweepers.__setFailure(null);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('route-row-3')).toBeOnTheScreen();
  });

  it('shows a labelled loading state', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const real = fakeSweepers.listDistricts.bind(fakeSweepers);
    jest.spyOn(fakeSweepers, 'listDistricts').mockImplementation(async () => {
      await gate;
      return real();
    });
    await renderRouter(appRoutes(), { initialUrl: '/street-sweepers' });
    expect(await screen.findByLabelText('Loading route assignments')).toBeOnTheScreen();
    release();
    expect(await screen.findByTestId('route-row-3')).toBeOnTheScreen();
  });

  it('native: the map fallback shows and rows still update the card', async () => {
    mockUseRealMap = true;
    await open();
    expect(screen.getByText('The route map is available in the web portal.')).toBeOnTheScreen();
    await fireEvent.press(row(2));
    expect(card().getByRole('header', { name: 'Route #2 • Osmeña Test' })).toBeOnTheScreen();
  });
});

describe('accessibility (AC-38)', () => {
  it('rows are named buttons with status text, a selected state and a 44 px target; dots are hidden', async () => {
    await open();
    const two = screen.getByRole('button', { name: 'Route 2, Osmeña Test, SAMPLE, BRAVO, Awaiting check-in' });
    const style = typeof two.props.style === 'function' ? two.props.style({ pressed: false }) : two.props.style;
    expect((Object.assign({}, ...[style].flat(3).filter(Boolean)) as { minHeight?: number }).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(two);
    expect(two).toBeSelected();
    const dot = screen.getByTestId('route-dot-1', { includeHiddenElements: true });
    expect(dot).toHaveProp('accessibilityElementsHidden', true);
    expect(dot).toHaveProp('aria-hidden', true);
  });
});
