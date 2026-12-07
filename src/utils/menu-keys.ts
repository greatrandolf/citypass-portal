/**
 * WAI-ARIA menu keyboard model: which item gets focus for a key, given the focused item (`-1` for
 * none) and the item count. Returns `null` for keys the menu does not handle. Pure.
 */
export function menuKeyTarget(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowDown':
      return current < 0 ? 0 : (current + 1) % count;
    case 'ArrowUp':
      return current <= 0 ? count - 1 : current - 1;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
