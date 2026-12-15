import { filterVendors, matchesWords, selectedForPrint, tokenizeQuery, vendorSearchText, type SearchableVendor } from '@/utils/vendor-search';

// Synthetic vendors only (invented names, addresses and numbers).
function v(seq: number, over: Partial<SearchableVendor> = {}): SearchableVendor {
  return {
    id: `CEB-VND-2026-${String(seq).padStart(4, '0')}`,
    fullName: `Vendor ${seq}`,
    associationCode: 'TVA',
    associationName: 'TEST VENDORS ASSOCIATION',
    businessType: 'DRY GOODS',
    businessAddress: `Test Street ${seq}`,
    contactNumber: null,
    registeredBarangay: null,
    residentialAddress: null,
    birthPlace: null,
    civilStatus: null,
    sex: null,
    expiryDate: '2027-11-25',
    ...over,
  };
}

const ids = (list: readonly SearchableVendor[]) => list.map((x) => x.id.slice(-4));

const LIST: SearchableVendor[] = [
  v(1, { fullName: 'Señora Testa Peña', businessAddress: 'Stall 12, Pearl Plazava Bldg.', contactNumber: '09170000123' }),
  v(2, { fullName: 'Dela-Cruz, Sample', associationCode: 'SVA', associationName: 'SAMPLE VENDORS ASSOCIATION', businessType: 'SOUVENIRS' }),
  v(3, {
    fullName: 'Fake Person',
    registeredBarangay: 'Test Barangay',
    residentialAddress: 'Fake Road 3',
    birthPlace: 'Mocktown',
    civilStatus: 'MARRIED',
    sex: 'M',
    expiryDate: '2026-12-05',
  }),
];

describe('tokenizeQuery (QS2)', () => {
  it('splits on whitespace, folds case and accents, and drops punctuation', () => {
    expect(tokenizeQuery('  Peña   STALL, 0917-482 . ')).toEqual(['pena', 'stall', '0917482']);
    expect(tokenizeQuery('')).toEqual([]);
    expect(tokenizeQuery(' - , ')).toEqual([]);
  });
});

describe('filterVendors (QS2)', () => {
  it('returns the same list for an empty query', () => {
    expect(filterVendors(LIST, '   ')).toBe(LIST);
  });

  it('requires every word, in any order, each in any field', () => {
    expect(ids(filterVendors(LIST, 'pearl plazava'))).toEqual(['0001']);
    expect(ids(filterVendors(LIST, 'plazava pearl'))).toEqual(['0001']);
    // "testa" (name) and "stall" (address) are in different fields.
    expect(ids(filterVendors(LIST, 'stall testa'))).toEqual(['0001']);
    expect(ids(filterVendors(LIST, 'pearl souvenirs'))).toEqual([]);
  });

  it('ignores case, accents and punctuation', () => {
    expect(ids(filterVendors(LIST, 'PENA'))).toEqual(['0001']);
    expect(ids(filterVendors(LIST, 'señora'))).toEqual(['0001']);
    expect(ids(filterVendors(LIST, 'bldg'))).toEqual(['0001']);
    expect(ids(filterVendors(LIST, 'delacruz'))).toEqual(['0002']);
    expect(ids(filterVendors(LIST, 'dela-cruz'))).toEqual(['0002']);
    expect(ids(filterVendors(LIST, 'cruz,'))).toEqual(['0002']);
  });

  it('matches contact numbers by digits', () => {
    expect(ids(filterVendors(LIST, '0917'))).toEqual(['0001']);
    expect(ids(filterVendors(LIST, '0917-000'))).toEqual(['0001']);
    expect(ids(filterVendors(LIST, '0917 000 0123'))).toEqual(['0001']);
  });

  it('searches ID, association, business type, barangay, residence, birthplace, civil status and sex', () => {
    expect(ids(filterVendors(LIST, 'CEB-VND-2026-0002'))).toEqual(['0002']);
    expect(ids(filterVendors(LIST, '0003'))).toEqual(['0003']);
    expect(ids(filterVendors(LIST, 'sva'))).toEqual(['0002']);
    expect(ids(filterVendors(LIST, 'sample association'))).toEqual(['0002']);
    expect(ids(filterVendors(LIST, 'dry goods'))).toEqual(['0001', '0003']);
    expect(ids(filterVendors(LIST, 'barangay'))).toEqual(['0003']);
    expect(ids(filterVendors(LIST, 'fake road'))).toEqual(['0003']);
    expect(ids(filterVendors(LIST, 'mocktown'))).toEqual(['0003']);
    expect(ids(filterVendors(LIST, 'married'))).toEqual(['0003']);
    expect(ids(filterVendors(LIST, 'married m'))).toEqual(['0003']);
  });

  it('matches the expiry as YYYY-MM-DD and as displayed', () => {
    expect(ids(filterVendors(LIST, '2026-12-05'))).toEqual(['0003']);
    expect(ids(filterVendors(LIST, 'Dec 05, 2026'))).toEqual(['0003']);
    expect(ids(filterVendors(LIST, 'nov 25 2027'))).toEqual(['0001', '0002']);
  });

  it('keeps the input order', () => {
    const reversed = [...LIST].reverse();
    expect(ids(filterVendors(reversed, 'test'))).toEqual(['0003', '0002', '0001']);
  });

  it('does not match a word across two fields', () => {
    // Name ends "peña", address starts "stall": "penastall" is in neither.
    expect(matchesWords(vendorSearchText(LIST[0]), ['penastall'])).toBe(false);
  });
});

describe('selectedForPrint (Amendment A)', () => {
  const all = new Set(LIST.map((v) => v.id));

  it('without a search returns every selected vendor in list order', () => {
    expect(ids(selectedForPrint(LIST, all, ''))).toEqual(['0001', '0002', '0003']);
    expect(ids(selectedForPrint(LIST, new Set([LIST[2].id, LIST[0].id]), '  '))).toEqual(['0001', '0003']);
  });

  it('while searching returns only the selected vendors that match (AC-A1)', () => {
    expect(ids(selectedForPrint(LIST, all, 'married'))).toEqual(['0003']);
    // A selected vendor hidden by the search is not printed; an unselected match is not either.
    expect(ids(selectedForPrint(LIST, new Set([LIST[0].id]), 'married'))).toEqual([]);
    expect(ids(selectedForPrint(LIST, new Set([LIST[0].id, LIST[2].id]), 'married'))).toEqual(['0003']);
  });

  it('handles a list that has not loaded', () => {
    expect(selectedForPrint(undefined, all, 'x')).toEqual([]);
  });

  it('never returns deactivated (revoked) vendors (vendor-deactivate AC7)', () => {
    const withStatus = [
      { ...LIST[0], status: 'active' as const },
      { ...LIST[1], status: 'revoked' as const },
      { ...LIST[2], status: 'active' as const },
    ];
    expect(ids(selectedForPrint(withStatus, all, ''))).toEqual(['0001', '0003']);
    expect(selectedForPrint(withStatus, new Set([LIST[1].id]), '')).toEqual([]);
  });

  it('under an association tab returns only the selected vendors of that association (association-filter-tabs AC9)', () => {
    expect(ids(selectedForPrint(LIST, all, '', 'all'))).toEqual(['0001', '0002', '0003']);
    expect(ids(selectedForPrint(LIST, all, '', 'SVA'))).toEqual(['0002']);
    expect(ids(selectedForPrint(LIST, all, '', 'TVA'))).toEqual(['0001', '0003']);
    // Tab AND search.
    expect(ids(selectedForPrint(LIST, all, 'married', 'TVA'))).toEqual(['0003']);
    expect(ids(selectedForPrint(LIST, all, 'married', 'SVA'))).toEqual([]);
    // Selections in other tabs are not printed.
    expect(ids(selectedForPrint(LIST, new Set([LIST[0].id]), '', 'SVA'))).toEqual([]);
  });

  it('matches codes case- and whitespace-insensitively, and the "No association" tab', () => {
    const list = [v(7, { associationCode: ' sva ' }), v(8, { associationCode: '' })];
    const sel = new Set(list.map((x) => x.id));
    expect(ids(selectedForPrint(list, sel, '', 'SVA'))).toEqual(['0007']);
    expect(ids(selectedForPrint(list, sel, '', '__none__'))).toEqual(['0008']);
  });
});
