/**
 * TEST-ONLY synthetic Street Sweepers data: district `district-2` "District 2" with 3 square routes
 * and 3 fictional cleaners (`SAMPLE, …`). No real names; shapes are test squares in Cebu City.
 */
import type { Assignment, Cleaner, District, LatLng, SweeperRoute } from '@/services/sweepers';

/** A ~110 m square whose south-west corner is `k` steps north of a fixed point. */
export function testSquare(k: number): LatLng[] {
  const lat = 10.3 + k * 0.002;
  return [
    [lat, 123.89],
    [lat, 123.891],
    [lat + 0.001, 123.891],
    [lat + 0.001, 123.89],
  ];
}

export const FIXTURE_DISTRICT: District = {
  id: 'district-2',
  name: 'District 2',
  outline: [
    [10.299, 123.889],
    [10.299, 123.892],
    [10.307, 123.892],
    [10.307, 123.889],
  ],
  landmarks: [{ name: 'Test Landmark', position: [10.303, 123.8905] }],
};

export const FIXTURE_ROUTES: SweeperRoute[] = [
  { id: 'd2-r01', districtId: 'district-2', number: 1, label: 'Fuente Test', street: 'Test Street North', polygon: testSquare(0), lastCheckIn: null },
  { id: 'd2-r02', districtId: 'district-2', number: 2, label: 'Osmeña Test', street: 'Test Street Middle', polygon: testSquare(1), lastCheckIn: null },
  { id: 'd2-r03', districtId: 'district-2', number: 3, label: 'Colon Test', street: 'Test Street South', polygon: testSquare(2), lastCheckIn: null },
];

export const FIXTURE_CLEANERS: Cleaner[] = [
  { id: 'CEB-SWP-2026-0001', fullName: 'SAMPLE, ALPHA', status: 'active', deactivatedAt: null },
  { id: 'CEB-SWP-2026-0002', fullName: 'SAMPLE, BRAVO', status: 'active', deactivatedAt: null },
  { id: 'CEB-SWP-2026-0003', fullName: 'SAMPLE, CHARLIE', status: 'active', deactivatedAt: null },
];

/** Route 1: ALPHA Mon–Fri 4–8 AM; route 2: BRAVO Mon–Fri 4–8 AM; route 3: unassigned. */
export const FIXTURE_ASSIGNMENTS: Assignment[] = [
  {
    id: 'a-1',
    cleanerId: 'CEB-SWP-2026-0001',
    routeId: 'd2-r01',
    districtId: 'district-2',
    daysOfWeek: [1, 2, 3, 4, 5],
    startMinute: 240,
    endMinute: 480,
    startDate: '2026-12-01',
    endDate: null,
    status: 'active',
  },
  {
    id: 'a-2',
    cleanerId: 'CEB-SWP-2026-0002',
    routeId: 'd2-r02',
    districtId: 'district-2',
    daysOfWeek: [1, 2, 3, 4, 5],
    startMinute: 240,
    endMinute: 480,
    startDate: '2026-12-01',
    endDate: null,
    status: 'active',
  },
];
