/** Layout breakpoints (window width, px). Re-exported by `src/constants/theme.ts`. */
export const Breakpoints = {
  /** >= 640: two-column form grid and table-style batch queue. */
  formTwoCol: 640,
  /** >= 1024: persistent sidebar instead of the top app bar. */
  sidebar: 1024,
  /** >= 1200: form + queue on the left, ID preview on the right. */
  twoColumn: 1200,
} as const;

export type BreakpointState = {
  width: number;
  isFormTwoCol: boolean;
  hasSidebar: boolean;
  isTwoColumn: boolean;
};

export function getBreakpoints(width: number): BreakpointState {
  return {
    width,
    isFormTwoCol: width >= Breakpoints.formTwoCol,
    hasSidebar: width >= Breakpoints.sidebar,
    isTwoColumn: width >= Breakpoints.twoColumn,
  };
}
