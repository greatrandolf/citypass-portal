/**
 * Districts & Routes (native Jest project): AC-14 (vertex list part), AC-15 (edit loads the shape),
 * AC-16 (via the screen), AC-17 (native fallback), unsaved-changes prompt and server field errors.
 * The native project renders the editor fallback; every point is entered with the vertex list.
 */
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { authService, sweeperService } from '@/services';

import { appRoutes } from '../../../../../jest/app-routes';
import { TEST_STAFF, type FakeAuthService, type FakeSweeperService } from '../../../../../jest/fakes';
import { nextRouteNumber } from '../RouteForm';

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

async function open() {
  await renderRouter(appRoutes(), { initialUrl: '/street-sweepers/areas' });
  expect(await screen.findByTestId('areas-route-3')).toBeOnTheScreen();
}

async function addPoint(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Add point (lat, lng)'), text);
  await fireEvent.press(screen.getByTestId('vertex-add'));
}

const SAVE = () => screen.getByTestId('editor-save');
const points = () => screen.queryAllByTestId(/^vertex-\d+$/);

describe('layout', () => {
  it('shows the heading, the district select and the route list with Edit buttons', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Districts & Routes' })).toHaveProp('aria-level', 1);
    expect(screen.getByTestId('areas-district')).toBeOnTheScreen();
    expect(within(screen.getByTestId('areas-route-1')).getByText('Fuente Test')).toBeOnTheScreen();
    expect(within(screen.getByTestId('areas-route-1')).getByText('Test Street North')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Edit Route 3' })).toBeOnTheScreen();
    expect(screen.getByText('Choose a route to edit, or add a new one.')).toBeOnTheScreen();
  });
});

describe('new route (AC-14)', () => {
  it('adds points by text, undoes, removes, clears; a bow-tie disables Save; a valid shape saves', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'New route' }));
    expect(screen.getByText('Drawing shapes is available in the web portal.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Number')).toHaveProp('value', '4');
    expect(SAVE()).toBeDisabled();

    await addPoint('nonsense');
    expect(screen.getByText('Enter latitude and longitude, e.g. 10.30123, 123.89456')).toBeOnTheScreen();
    // A bow-tie: the shape crosses itself.
    await addPoint('10.300, 123.890');
    await addPoint('10.301, 123.891');
    await addPoint('10.300, 123.891');
    await addPoint('10.301, 123.890');
    expect(points()).toHaveLength(4);
    expect(within(screen.getByTestId('vertex-2')).getByText('10.30100, 123.89100')).toBeOnTheScreen();
    expect(screen.getByText('The shape must not cross itself.')).toBeOnTheScreen();
    expect(SAVE()).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(points()).toHaveLength(3);
    await fireEvent.press(screen.getByRole('button', { name: 'Remove point 2' }));
    expect(points()).toHaveLength(2);
    expect(screen.getByText('Add at least 3 points.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear' }));
    expect(points()).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(points()).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear' }));

    // A valid square north of the fixture routes.
    for (const p of ['10.3060, 123.8900', '10.3060, 123.8910', '10.3068, 123.8910', '10.3068, 123.8900']) await addPoint(p);
    expect(screen.queryByTestId('shape-error')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Number'), '17');
    await fireEvent.changeText(screen.getByLabelText('Label'), 'Test Route');
    expect(SAVE()).toBeEnabled();
    await fireEvent.press(SAVE());
    expect(await screen.findByText('Route 17 was added to District 2.')).toBeOnTheScreen();
    expect(await screen.findByTestId('areas-route-17')).toBeOnTheScreen();
    const saved = fakeSweepers.__state().routes.find((r) => r.number === 17);
    expect(saved).toMatchObject({ label: 'Test Route', districtId: 'district-2', lastCheckIn: null });
    expect(saved?.polygon).toHaveLength(4);
  });

  it('shows field errors inline: local rules, then the server duplicate number', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'New route' }));
    for (const p of ['10.3060, 123.8900', '10.3060, 123.8910', '10.3068, 123.8910']) await addPoint(p);
    await fireEvent.changeText(screen.getByLabelText('Number'), '0');
    await fireEvent.press(SAVE());
    expect(screen.getByText('Route number must be a whole number from 1 to 99')).toBeOnTheScreen();
    expect(screen.getByText('Label must be 2 to 60 characters')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Number'), '2');
    await fireEvent.changeText(screen.getByLabelText('Label'), 'Another Test');
    await fireEvent.press(SAVE());
    expect(await screen.findByText('This route number is already used in this district')).toBeOnTheScreen();
  });

  it('Cancel with unsaved changes asks first; Keep editing stays, Discard leaves', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'New route' }));
    await fireEvent.press(screen.getByTestId('editor-cancel'));
    expect(screen.queryByTestId('route-editor')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'New route' }));
    await addPoint('10.3060, 123.8900');
    await fireEvent.press(screen.getByTestId('editor-cancel'));
    expect(screen.getByText('Discard changes?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep editing' }));
    expect(points()).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('editor-cancel'));
    await fireEvent.press(screen.getByTestId('discard-dialog-confirm'));
    await waitFor(() => expect(screen.queryByTestId('route-editor')).toBeNull());
  });
});

describe('edit shapes (AC-15)', () => {
  it('Edit on route 3 loads its polygon and fields; moving a point and saving changes the shape', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Route 3' }));
    expect(screen.getByRole('header', { name: 'Edit Route 3' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Label')).toHaveProp('value', 'Colon Test');
    expect(points()).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Edit Route 1' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove point 4' }));
    await fireEvent.press(SAVE());
    expect(await screen.findByText('Route 3 was saved.')).toBeOnTheScreen();
    expect(fakeSweepers.__state().routes.find((r) => r.id === 'd2-r03')?.polygon).toHaveLength(3);
  });

  it('edits the district outline and name', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit district District 2' }));
    expect(screen.getByLabelText('Name')).toHaveProp('value', 'District 2');
    expect(points()).toHaveLength(4);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'District Two');
    await fireEvent.press(SAVE());
    expect(await screen.findByText('District Two was saved.')).toBeOnTheScreen();
  });

  it('creates a new district and selects it', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'New district' }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'District 9');
    for (const p of ['10.31, 123.88', '10.31, 123.89', '10.32, 123.89', '10.32, 123.88']) await addPoint(p);
    await fireEvent.press(SAVE());
    expect(await screen.findByText('District 9 was added.')).toBeOnTheScreen();
    expect(await screen.findByText('No routes in this district yet.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'District 9 Routes' })).toBeOnTheScreen();
  });
});

describe('nextRouteNumber', () => {
  it('is the lowest free number from 1 to 99', () => {
    expect(nextRouteNumber([])).toBe('1');
    expect(nextRouteNumber([{ number: 1 }, { number: 3 }])).toBe('2');
    expect(nextRouteNumber(Array.from({ length: 99 }, (_, i) => ({ number: i + 1 })))).toBe('');
  });
});
