import { cleanText } from '@/utils/validation';

/** The civil status choices offered by the form, in display order. */
export const CIVIL_STATUS_OPTIONS = ['Single', 'Married', 'Widowed', 'Separated', 'Annulled'] as const;

export type CivilStatusOption = (typeof CIVIL_STATUS_OPTIONS)[number];

/** Label of the empty choice (stored as '' in the form, saved as null). */
export const CIVIL_STATUS_NOT_SET_LABEL = 'Not set';

/** Label for a stored value that matches no option (e.g. "LIVE-IN" from an XLS import). */
export function legacyCivilStatusLabel(raw: string): string {
  return `${cleanText(raw)} (current value)`;
}

/** The option whose name equals `raw` (trimmed, whitespace collapsed, any case), or null. */
export function matchCivilStatus(raw: string): CivilStatusOption | null {
  const key = cleanText(raw).toLowerCase();
  if (!key) return null;
  return CIVIL_STATUS_OPTIONS.find((option) => option.toLowerCase() === key) ?? null;
}

export type CivilStatusChoice = { value: string; label: string };

export type CivilStatusChoices = {
  /** "Not set" (''), the five options, then the stored value itself when it matches none. */
  options: readonly CivilStatusChoice[];
  /** The checked choice's value: the matched option, the legacy value, or ''. */
  selected: string;
};

/**
 * Choices for the Civil Status dropdown given the stored (possibly legacy) value. A stored value
 * that matches an option case-insensitively (e.g. "SINGLE") checks that option; any other
 * non-blank value is kept as an extra "(current value)" entry so it is shown and not lost.
 */
export function civilStatusChoices(raw: string): CivilStatusChoices {
  const base: CivilStatusChoice[] = [
    { value: '', label: CIVIL_STATUS_NOT_SET_LABEL },
    ...CIVIL_STATUS_OPTIONS.map((option) => ({ value: option, label: option })),
  ];
  const matched = matchCivilStatus(raw);
  if (matched) return { options: base, selected: matched };
  if (!cleanText(raw)) return { options: base, selected: '' };
  return { options: [...base, { value: raw, label: legacyCivilStatusLabel(raw) }], selected: raw };
}
