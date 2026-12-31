// The room clock can be turned by the reader. Use the actual civil date at
// the start of a visit for the decoration, and room time only for its light.
export function festivalVisit(now = new Date()) {
  const shanghai = new Date(now.getTime() + 8 * 3600000);
  const m = shanghai.getUTCMonth() + 1,
    d = shanghai.getUTCDate();
  if ((m === 12 && d >= 24) || (m === 1 && d <= 7)) return true;
  // Some ICU releases put the start of the 2027 lunar year a day late.
  // Shanghai dates, lunar 12/23 through 1/15, per the Observatory calendar:
  // https://www.hko.gov.hk/tc/gts/time/calendar/pdf/files/2027.pdf
  if (shanghai.getUTCFullYear() === 2027) return (m === 1 && d >= 30) || (m === 2 && d <= 20);
  if (m > 3) return false;
  try {
    const calendar = new Intl.DateTimeFormat('en-u-ca-chinese', {
      timeZone: 'Asia/Shanghai',
      month: 'numeric',
      day: 'numeric',
    });
    if (calendar.resolvedOptions().calendar !== 'chinese') return false;
    const parts = Object.fromEntries(
      calendar.formatToParts(now).map(({ type, value }) => [type, Number(value)])
    );
    return (parts.month === 12 && parts.day >= 23) || (parts.month === 1 && parts.day <= 15);
  } catch {
    return false;
  }
}
