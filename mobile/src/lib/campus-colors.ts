export type CampusColors = {
  /** The banner background; white text must read clearly on it. */
  primary: string;
  /** A small accent that sits on the primary color. */
  secondary: string;
};

export const DEFAULT_CAMPUS_COLORS: CampusColors = { primary: '#223D82', secondary: '#7A9CFF' };

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Accept only the color format used in the database when reading a palette from route params. */
export function campusButtonColors(primary?: string, secondary?: string): CampusColors {
  return {
    primary: typeof primary === 'string' && HEX_COLOR.test(primary) ? primary : DEFAULT_CAMPUS_COLORS.primary,
    secondary: typeof secondary === 'string' && HEX_COLOR.test(secondary) ? secondary : DEFAULT_CAMPUS_COLORS.secondary,
  };
}
