export type Season = 'christmas' | 'newyear';

/**
 * Which festive theme the storefront shows on a given day (local time).
 * Christmas: Dec 1 – Dec 30. New Year: Dec 31 – Jan 7. Otherwise none.
 */
export const getSeason = (date: Date = new Date()): Season | null => {
  const month = date.getMonth(); // 0 = Jan, 11 = Dec
  const day = date.getDate();

  if (month === 11) return day === 31 ? 'newyear' : 'christmas';
  if (month === 0 && day <= 7) return 'newyear';
  return null;
};

/** The year being welcomed: Dec 31, 2026 and Jan 1, 2027 both give 2027. */
export const getNewYear = (date: Date = new Date()): number =>
  date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();

/**
 * Lets developers preview a theme on any date with ?season=christmas|newyear|none.
 * Returns undefined when there is no override (or outside dev builds).
 */
export const getSeasonOverride = (search: string, isDev: boolean): Season | null | undefined => {
  if (!isDev) return undefined;
  const value = new URLSearchParams(search).get('season');
  if (value === 'christmas' || value === 'newyear') return value;
  if (value === 'none') return null;
  return undefined;
};
