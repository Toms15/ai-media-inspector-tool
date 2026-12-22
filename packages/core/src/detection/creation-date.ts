/** EXIF's "2026:11:30 09:15:00", or an XMP ISO 8601 date with an optional time and zone. */
const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/**
 * The first date that can be read, as ISO 8601 with offset (`+00:00` when the
 * file gives none), or null. A date that does not exist is ignored, not guessed.
 */
export function firstCreationDate(dates: readonly string[]): string | null {
  for (const date of dates) {
    const match = EXIF_DATE.exec(date) ?? ISO_DATE.exec(date);
    if (!match) continue;

    const [, year = '', month = '', day = '', hour = '00', minute = '00', second = '00', zone = 'Z'] = match;
    const offset = zone === 'Z' || zone === '-00:00' ? '+00:00' : zone;
    const exists =
      isCalendarDay(Number(year), Number(month), Number(day)) &&
      Number(hour) < 24 &&
      Number(minute) < 60 &&
      Number(second) < 60 &&
      Number(offset.slice(1, 3)) <= 24 && // As PHP, which the plugin's detector uses.
      Number(offset.slice(4)) < 60;
    if (exists) return `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`;
  }
  return null;
}

function isCalendarDay(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = month === 2 ? (isLeapYear ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  return day <= days;
}
