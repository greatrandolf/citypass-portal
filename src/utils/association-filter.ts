import type { Vendor } from '@/services';

/** Tab value that shows every vendor. */
export const ALL_ASSOCIATIONS = 'all';
/** Tab value for vendors whose association code is blank (legacy or hand-edited docs only). */
export const NO_ASSOCIATION = '__none__';

export const ALL_ASSOCIATIONS_LABEL = 'All associations';
export const NO_ASSOCIATION_LABEL = 'No association';

/** Fields the association filter looks at. */
export type AssociationVendor = Pick<Vendor, 'associationCode' | 'associationName'>;

export type AssociationTab = {
  /** `ALL_ASSOCIATIONS`, a normalized code, or `NO_ASSOCIATION`. */
  value: string;
  /** Visible text: `All associations`, the code, or `No association`. */
  label: string;
  /** Vendors in this tab, over the whole list (not narrowed by the search). */
  count: number;
  /** The association's most common full name for this code, when known. */
  name?: string;
};

/** Trimmed and upper-cased ("  plazava " -> "PLAZAVA"). */
export function normalizeAssociationCode(code: string | null | undefined): string {
  return (code ?? '').trim().toUpperCase();
}

/** The tab a vendor belongs to: its normalized code, or `NO_ASSOCIATION` when blank. */
export function associationKey(vendor: Pick<AssociationVendor, 'associationCode'>): string {
  return normalizeAssociationCode(vendor.associationCode) || NO_ASSOCIATION;
}

/** True when the vendor belongs to the tab `value` (ALL matches every vendor). */
export function matchesAssociation(vendor: Pick<AssociationVendor, 'associationCode'>, value: string): boolean {
  return value === ALL_ASSOCIATIONS || associationKey(vendor) === value;
}

/**
 * The filter tabs for a vendor list: ALL first, then each distinct code present (A→Z), then
 * "No association" last, only when some vendor has a blank code. One pass over the list.
 */
export function associationTabs(vendors: readonly AssociationVendor[]): AssociationTab[] {
  const counts = new Map<string, number>();
  // code -> name -> occurrences, to pick each code's most common full name.
  const names = new Map<string, Map<string, number>>();
  for (const vendor of vendors) {
    const key = associationKey(vendor);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const name = vendor.associationName?.trim();
    if (key !== NO_ASSOCIATION && name) {
      const byName = names.get(key) ?? new Map<string, number>();
      byName.set(name, (byName.get(name) ?? 0) + 1);
      names.set(key, byName);
    }
  }

  const codes = [...counts.keys()].filter((key) => key !== NO_ASSOCIATION).sort((a, b) => a.localeCompare(b));
  const tabs: AssociationTab[] = [{ value: ALL_ASSOCIATIONS, label: ALL_ASSOCIATIONS_LABEL, count: vendors.length }];
  for (const code of codes) {
    const tab: AssociationTab = { value: code, label: code, count: counts.get(code) ?? 0 };
    const name = mostCommon(names.get(code));
    if (name) tab.name = name;
    tabs.push(tab);
  }
  const none = counts.get(NO_ASSOCIATION);
  if (none) tabs.push({ value: NO_ASSOCIATION, label: NO_ASSOCIATION_LABEL, count: none });
  return tabs;
}

/** The entry with the highest count; ties keep the first seen. */
function mostCommon(counts: Map<string, number> | undefined): string | undefined {
  if (!counts) return undefined;
  let best: string | undefined;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/** The full name to show under an option: the known name, unless it only repeats the code. */
export function associationDisplayName(tab: Pick<AssociationTab, 'label' | 'name'>): string | undefined {
  return tab.name && tab.name.toUpperCase() !== tab.label.toUpperCase() ? tab.name : undefined;
}

/** A filter option's text with its total: "PLAZAVA (47)", "All associations (136)". */
export function associationOptionLabel(tab: Pick<AssociationTab, 'label' | 'count'>): string {
  return `${tab.label} (${tab.count})`;
}
