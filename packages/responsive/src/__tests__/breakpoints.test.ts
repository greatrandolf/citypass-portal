import { getBreakpoints } from '@packages/responsive';

describe('getBreakpoints', () => {
  it.each([
    [320, false, false, false],
    [639, false, false, false],
    [640, true, false, false],
    [1023, true, false, false],
    [1024, true, true, false],
    [1199, true, true, false],
    [1200, true, true, true],
    [1440, true, true, true],
  ])('width %i', (width, isFormTwoCol, hasSidebar, isTwoColumn) => {
    expect(getBreakpoints(width)).toEqual({ width, isFormTwoCol, hasSidebar, isTwoColumn });
  });
});
