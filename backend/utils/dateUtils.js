const TIMEZONE = 'Asia/Kolkata';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * Returns today's date string in YYYY-MM-DD format in Asia/Kolkata timezone.
 */
const getTodayIST = () => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
};

/**
 * Validates whether a string is a valid YYYY-MM-DD calendar date.
 */
const isValidDateString = (dateStr) => {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

/**
 * Returns true if dateStr (YYYY-MM-DD) is strictly before today in IST.
 */
const isPastDateIST = (dateStr) => {
  return dateStr < getTodayIST();
};

/**
 * Returns the day name (e.g. 'Monday') for a YYYY-MM-DD date in IST.
 */
const getWeekdayIST = (dateStr) => {
  const date = new Date(`${dateStr}T12:00:00+05:30`);
  const dayName = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    weekday: 'long',
  }).format(date);
  return dayName;
};

/**
 * Formats YYYY-MM-DD into a human-readable date like "16 December 2026".
 */
const formatReadableDateIST = (dateStr) => {
  if (!isValidDateString(dateStr)) return dateStr;
  const date = new Date(`${dateStr}T12:00:00+05:30`);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};

/**
 * Formats token number as 3-digit padded string (e.g. 1 -> "001", 25 -> "025").
 */
const formatTokenNumber = (num) => {
  return String(num).padStart(3, '0');
};

/**
 * Returns a YYYY-MM-DD date offset by `days` from today in IST.
 */
const getOffsetDateIST = (days) => {
  const today = getTodayIST();
  const date = new Date(`${today}T12:00:00+05:30`);
  date.setUTCDate(date.getUTCDate() + days);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

module.exports = {
  TIMEZONE,
  WEEKDAYS,
  getTodayIST,
  isValidDateString,
  isPastDateIST,
  getWeekdayIST,
  formatReadableDateIST,
  formatTokenNumber,
  getOffsetDateIST,
};
