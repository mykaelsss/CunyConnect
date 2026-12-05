/**
 * Each Campus's school colors, by short code, for the Campus Feed banner.
 * Hunter's come from its Visual Identity Standards (Hunter Purple, PMS 267; Hunter Gold, PMS 123).
 * BMCC's guidelines name Pantone 293 C blue and an orange secondary color; these are Pantone's values.
 * Any other Campus gets the app's own navy until its colors are added here.
 */
export type CampusColors = {
  /** The banner background; white text must read clearly on it. */
  primary: string;
  /** A small accent that sits on the primary color. */
  secondary: string;
};

const DEFAULT_COLORS: CampusColors = { primary: '#223D82', secondary: '#7A9CFF' };

const CAMPUS_COLORS: Record<string, CampusColors> = {
  HTR: { primary: '#5F259F', secondary: '#FFC72A' },
  BMCC: { primary: '#003DA5', secondary: '#FF6600' },
};

export function campusColors(shortCode: string | undefined): CampusColors {
  return (shortCode && CAMPUS_COLORS[shortCode]) || DEFAULT_COLORS;
}
