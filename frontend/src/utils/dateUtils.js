const TIMEZONE = 'Asia/Kolkata';

export const getTodayIST = () => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
};

export const getOffsetDateIST = (days) => {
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

export const getWeekdayIST = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(`${dateStr}T12:00:00+05:30`);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    weekday: 'long',
  }).format(date);
};

export const formatReadableDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(`${dateStr}T12:00:00+05:30`);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};

export const formatTimeIST = (isoDate) => {
  if (!isoDate) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(isoDate));
};

export const formatToken = (num) => {
  if (num === null || num === undefined) return '---';
  return String(num).padStart(3, '0');
};
