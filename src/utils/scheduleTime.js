const { DateTime } = require('luxon');

const WEEKDAYS = {
  monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6, sunday: 7, sun: 7,
};

class ScheduleError extends Error {}

function parseTime(time) {
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(String(time || '').trim());
  if (!m) throw new ScheduleError('time must look like "14:30" or "2:30 PM"');
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const ampm = m[3] && m[3].toLowerCase();
  if (minute > 59) throw new ScheduleError('time has invalid minutes');
  if (ampm) {
    if (hour < 1 || hour > 12) throw new ScheduleError('12-hour time must use hours 1-12');
    if (ampm === 'pm' && hour !== 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
  } else if (hour > 23) {
    throw new ScheduleError('time has invalid hour');
  }
  return { hour, minute };
}

/**
 * day  : weekday name ("Monday", "mon") -> NEXT occurrence of that weekday (today if the time is still ahead)
 *        or a calendar date "YYYY-MM-DD"
 * time : "HH:mm" (24h) or "h:mm AM/PM"
 * Returns a JS Date (absolute instant) for that wall-clock time in `timezone`.
 */
function computeRunAt({ day, time, timezone, now = DateTime.now() }) {
  if (!DateTime.local().setZone(timezone).isValid) throw new ScheduleError(`Invalid timezone "${timezone}"`);
  const { hour, minute } = parseTime(time);
  const nowTz = now.setZone(timezone);
  const d = String(day || '').trim();

  let target;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [year, month, dd] = d.split('-').map(Number);
    target = DateTime.fromObject({ year, month, day: dd, hour, minute }, { zone: timezone });
    if (!target.isValid) throw new ScheduleError(`"${d}" is not a real calendar date`);
    if (target <= nowTz) throw new ScheduleError('That date and time is already in the past');
  } else if (WEEKDAYS[d.toLowerCase()]) {
    const wanted = WEEKDAYS[d.toLowerCase()];
    target = nowTz.set({ hour, minute, second: 0, millisecond: 0 });
    target = target.plus({ days: (wanted - nowTz.weekday + 7) % 7 });
    if (target <= nowTz) target = target.plus({ days: 7 });
  } else {
    throw new ScheduleError('day must be a weekday name (e.g. "Monday") or a date "YYYY-MM-DD"');
  }
  return target.toJSDate();
}

module.exports = { computeRunAt, parseTime, ScheduleError };
