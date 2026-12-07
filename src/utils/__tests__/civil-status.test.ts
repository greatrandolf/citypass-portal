import {
  CIVIL_STATUS_NOT_SET_LABEL,
  CIVIL_STATUS_OPTIONS,
  civilStatusChoices,
  legacyCivilStatusLabel,
  matchCivilStatus,
} from '@/utils/civil-status';

describe('civil-status', () => {
  it('has the five options in a fixed order', () => {
    expect(CIVIL_STATUS_OPTIONS).toEqual(['Single', 'Married', 'Widowed', 'Separated', 'Annulled']);
    expect(CIVIL_STATUS_NOT_SET_LABEL).toBe('Not set');
  });

  it('matches an option case-insensitively, ignoring surrounding and repeated spaces', () => {
    expect(matchCivilStatus('SINGLE')).toBe('Single');
    expect(matchCivilStatus('  married ')).toBe('Married');
    expect(matchCivilStatus('Widowed')).toBe('Widowed');
    expect(matchCivilStatus('annulled')).toBe('Annulled');
    expect(matchCivilStatus('LIVE-IN')).toBeNull();
    expect(matchCivilStatus('')).toBeNull();
    expect(matchCivilStatus('   ')).toBeNull();
  });

  it('empty: "Not set" is selected and there is no legacy entry', () => {
    const { options, selected } = civilStatusChoices('');
    expect(selected).toBe('');
    expect(options.map((o) => o.label)).toEqual(['Not set', 'Single', 'Married', 'Widowed', 'Separated', 'Annulled']);
    expect(options.map((o) => o.value)).toEqual(['', 'Single', 'Married', 'Widowed', 'Separated', 'Annulled']);
    expect(civilStatusChoices('  ').selected).toBe('');
    expect(civilStatusChoices('  ').options).toHaveLength(6);
  });

  it('a stored value matching an option checks that option (no legacy entry)', () => {
    const { options, selected } = civilStatusChoices('SINGLE');
    expect(selected).toBe('Single');
    expect(options).toHaveLength(6);
  });

  it('an unknown stored value is a legacy entry at the end, selected and kept as stored', () => {
    const { options, selected } = civilStatusChoices('LIVE-IN');
    expect(selected).toBe('LIVE-IN');
    expect(options).toHaveLength(7);
    expect(options[6]).toEqual({ value: 'LIVE-IN', label: 'LIVE-IN (current value)' });
    expect(legacyCivilStatusLabel(' Common  law ')).toBe('Common law (current value)');
  });
});
