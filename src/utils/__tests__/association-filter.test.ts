import {
  ALL_ASSOCIATIONS,
  associationKey,
  ALL_ASSOCIATIONS_LABEL,
  associationDisplayName,
  associationOptionLabel,
  associationTabs,
  matchesAssociation,
  NO_ASSOCIATION,
  normalizeAssociationCode,
} from '@/utils/association-filter';

// Synthetic codes and names only.
const v = (associationCode: string, associationName = '') => ({ associationCode, associationName });

describe('association-filter', () => {
  it('normalizes codes (trim + upper-case) and maps blanks to NO_ASSOCIATION', () => {
    expect(normalizeAssociationCode('  tva ')).toBe('TVA');
    expect(normalizeAssociationCode('')).toBe('');
    expect(normalizeAssociationCode(undefined)).toBe('');
    expect(associationKey(v(' sva'))).toBe('SVA');
    expect(associationKey(v('   '))).toBe(NO_ASSOCIATION);
  });

  it('puts ALL first, sorts codes A→Z, de-duplicates across case and whitespace, and counts (AC2)', () => {
    const tabs = associationTabs([v('ZZ'), v('aa '), v('AA'), v('MM')]);
    expect(tabs.map((t) => t.label)).toEqual(['All associations', 'AA', 'MM', 'ZZ']);
    expect(tabs.map((t) => t.value)).toEqual([ALL_ASSOCIATIONS, 'AA', 'MM', 'ZZ']);
    expect(tabs.map((t) => t.count)).toEqual([4, 2, 1, 1]);
  });

  it('adds a final "No association" tab only when a vendor has a blank code (AC4)', () => {
    expect(associationTabs([v('TVA'), v('SVA')]).some((t) => t.value === NO_ASSOCIATION)).toBe(false);
    const tabs = associationTabs([v(''), v('TVA'), v('  ')]);
    expect(tabs.map((t) => t.label)).toEqual(['All associations', 'TVA', 'No association']);
    expect(tabs[2]).toMatchObject({ value: NO_ASSOCIATION, count: 2 });
  });

  it('returns only ALL (count 0) for an empty list', () => {
    expect(associationTabs([])).toEqual([{ value: ALL_ASSOCIATIONS, label: ALL_ASSOCIATIONS_LABEL, count: 0 }]);
  });

  it("keeps each code's most common full name", () => {
    const tabs = associationTabs([
      v('TVA', 'Test Vendors Assoc.'),
      v('TVA', 'TEST VENDORS ASSOCIATION'),
      v('tva', 'TEST VENDORS ASSOCIATION'),
      v('SVA'),
    ]);
    expect(tabs.find((t) => t.value === 'TVA')?.name).toBe('TEST VENDORS ASSOCIATION');
    expect(tabs.find((t) => t.value === 'SVA')?.name).toBeUndefined();
  });

  it('labels each option with its total, and shows the full name only when it adds something', () => {
    expect(ALL_ASSOCIATIONS_LABEL).toBe('All associations');
    expect(associationOptionLabel({ label: 'TVA', count: 52 })).toBe('TVA (52)');
    expect(associationOptionLabel({ label: ALL_ASSOCIATIONS_LABEL, count: 136 })).toBe('All associations (136)');
    expect(associationDisplayName({ label: 'TVA', name: 'Test Vendors Association' })).toBe('Test Vendors Association');
    expect(associationDisplayName({ label: 'TVA' })).toBeUndefined();
    // A "name" equal to the code adds nothing.
    expect(associationDisplayName({ label: 'TVA', name: 'tva' })).toBeUndefined();
  });

  it('handles dashed codes as one tab (AC7)', () => {
    const vendors = [v('SAVE-A', 'SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION'), v(' save-a '), v('SAVEA'), v('TVA')];
    expect(associationKey(v(' save-a '))).toBe('SAVE-A');
    const tabs = associationTabs(vendors);
    expect(tabs.map((t) => [t.label, t.count])).toEqual([
      ['All associations', 4],
      ['SAVE-A', 2],
      ['SAVEA', 1],
      ['TVA', 1],
    ]);
    expect(tabs[1].name).toBe('SIDEWALK AREA VENDORS EMPOWERMENT - ASSOCIATION');
    expect(associationOptionLabel(tabs[1])).toBe('SAVE-A (2)');
    expect(matchesAssociation(v('save-a'), 'SAVE-A')).toBe(true);
    expect(matchesAssociation(v('SAVEA'), 'SAVE-A')).toBe(false);
  });

  it('matchesAssociation: ALL matches everyone, a code its vendors, NO_ASSOCIATION the blanks', () => {
    expect(matchesAssociation(v('TVA'), ALL_ASSOCIATIONS)).toBe(true);
    expect(matchesAssociation(v(''), ALL_ASSOCIATIONS)).toBe(true);
    expect(matchesAssociation(v(' tva'), 'TVA')).toBe(true);
    expect(matchesAssociation(v('SVA'), 'TVA')).toBe(false);
    expect(matchesAssociation(v(''), NO_ASSOCIATION)).toBe(true);
    expect(matchesAssociation(v('TVA'), NO_ASSOCIATION)).toBe(false);
  });
});
