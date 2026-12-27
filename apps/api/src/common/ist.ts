/** TASK-29: every date people read is dd-mm-yyyy, in India's time. */
const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
export const dmy = (d: Date) => parts.format(d).replace(/\//g, '-');

/** "2026-12-27" → "27-12-2026"; anything else stays as it is. */
export const dmyText = (iso: string) =>
  iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3-$2-$1');

/** "Sat 02-01-2027" */
export const dayDmy = (d: Date) =>
  `${d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short' })} ${dmy(d)}`;
