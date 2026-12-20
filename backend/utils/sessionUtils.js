const { getTodayIST, getCurrentMinutesIST } = require('./dateUtils');

const SESSIONS = {
  morning: {
    key: 'morning',
    label: 'Morning Session',
    startTime: '11:00',
    endTime: '14:30',
    displayTiming: '11:00 AM – 2:30 PM',
    durationMinutes: 210,
    startMinutes: 11 * 60, // 660
    endMinutes: 14 * 60 + 30, // 870
    prefix: 'M',
  },
  evening: {
    key: 'evening',
    label: 'Evening Session',
    startTime: '18:30',
    endTime: '22:30',
    displayTiming: '6:30 PM – 10:30 PM',
    durationMinutes: 240,
    startMinutes: 18 * 60 + 30, // 1110
    endMinutes: 22 * 60 + 30, // 1350
    prefix: 'E',
  },
};

const VALID_SESSIONS = ['morning', 'evening'];

const isValidSession = (session) => VALID_SESSIONS.includes(session);

/**
 * Computes automatic session capacity from averageConsultationTime (in minutes).
 * Morning = floor(210 / avg), Evening = floor(240 / avg).
 */
const calculateSessionCapacity = (session, averageConsultationTime = 10) => {
  const avg = Math.max(1, Number(averageConsultationTime) || 10);
  const cfg = SESSIONS[session];
  if (!cfg) return 0;
  return Math.floor(cfg.durationMinutes / avg);
};

/**
 * Returns the configured custom token limit for a session, falling back to
 * automatic calculation from averageConsultationTime.
 */
const getSessionCapacity = (session, settings) => {
  if (session === 'morning' && settings?.morningTokenLimit) {
    return Number(settings.morningTokenLimit);
  }
  if (session === 'evening' && settings?.eveningTokenLimit) {
    return Number(settings.eveningTokenLimit);
  }
  return calculateSessionCapacity(session, settings?.averageConsultationTime || 10);
};

/**
 * Validates whether booking for `appointmentDate` + `session` is within allowed
 * consultation hours in Asia/Kolkata.
 * - Morning bookings: 11:00 AM - 2:30 PM
 * - Evening bookings: 6:30 PM - 10:30 PM
 * For today: blocks booking if that session's consultation hours have already ended.
 */
const validateSessionBookingWindow = (appointmentDate, session) => {
  if (!isValidSession(session)) {
    return {
      valid: false,
      message: 'Please select a valid consultation session (morning or evening).',
    };
  }

  const cfg = SESSIONS[session];
  const todayIST = getTodayIST();

  if (appointmentDate === todayIST) {
    const nowMinutes = getCurrentMinutesIST();
    if (nowMinutes > cfg.endMinutes) {
      return {
        valid: false,
        message: `${cfg.label} (${cfg.displayTiming} IST) consultation hours have ended for today. Please choose Evening session or a future date.`,
      };
    }
  }

  return { valid: true };
};

/**
 * Determines the most relevant current/upcoming session for today in IST.
 */
const getDefaultActiveSessionIST = () => {
  const nowMinutes = getCurrentMinutesIST();
  if (nowMinutes <= SESSIONS.morning.endMinutes) return 'morning';
  return 'evening';
};

module.exports = {
  SESSIONS,
  VALID_SESSIONS,
  isValidSession,
  calculateSessionCapacity,
  getSessionCapacity,
  validateSessionBookingWindow,
  getDefaultActiveSessionIST,
};
