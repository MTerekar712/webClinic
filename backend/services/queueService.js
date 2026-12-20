const Appointment = require('../models/Appointment');
const { getClinicSettings } = require('./settingsService');
const { getSessionAvailability } = require('./tokenService');
const { getTodayIST, formatTokenNumber } = require('../utils/dateUtils');
const {
  SESSIONS,
  isValidSession,
  getDefaultActiveSessionIST,
} = require('../utils/sessionUtils');

const getFirstNameOnly = (fullName) => {
  if (!fullName || typeof fullName !== 'string') return 'Patient';
  const first = fullName.trim().split(/\s+/)[0];
  return first || 'Patient';
};

/**
 * Computes the anonymized public live queue snapshot for a given date & session.
 * Never exposes mobile numbers or full patient details.
 */
const getQueueSnapshot = async (dateStr, session) => {
  const targetDate = dateStr || getTodayIST();
  const targetSession = isValidSession(session) ? session : getDefaultActiveSessionIST();
  const sessionCfg = SESSIONS[targetSession];

  const settings = await getClinicSettings();
  const avgConsultTime = settings.averageConsultationTime || 10;

  const [appointments, availability] = await Promise.all([
    Appointment.find({ appointmentDate: targetDate, session: targetSession })
      .sort({ tokenNumber: 1 })
      .select('tokenNumber session patientName status bookingTime')
      .lean(),
    getSessionAvailability(targetDate, targetSession, settings),
  ]);

  const inProgress = appointments.find((a) => a.status === 'In Progress') || null;
  const waitingList = appointments.filter((a) => a.status === 'Waiting');
  const completedList = appointments.filter((a) => a.status === 'Completed');
  const cancelledList = appointments.filter((a) => a.status === 'Cancelled');

  const nextWaiting = waitingList.length > 0 ? waitingList[0] : null;

  return {
    date: targetDate,
    session: targetSession,
    sessionLabel: sessionCfg.label,
    sessionTiming: sessionCfg.displayTiming,
    capacity: availability.capacity,
    availableTokens: availability.availableTokens,
    clinicName: settings.clinicName,
    doctorName: settings.doctorName,
    averageConsultationTime: avgConsultTime,
    currentlyConsulting: inProgress
      ? {
          tokenNumber: inProgress.tokenNumber,
          formattedToken: formatTokenNumber(inProgress.tokenNumber, targetSession),
          patientFirstName: getFirstNameOnly(inProgress.patientName),
          status: inProgress.status,
        }
      : null,
    nextToken: nextWaiting
      ? {
          tokenNumber: nextWaiting.tokenNumber,
          formattedToken: formatTokenNumber(nextWaiting.tokenNumber, targetSession),
        }
      : null,
    waitingCount: waitingList.length,
    completedCount: completedList.length,
    cancelledCount: cancelledList.length,
    totalActiveCount: waitingList.length + (inProgress ? 1 : 0) + completedList.length,
    waitingTokens: waitingList.map((item, idx) => ({
      tokenNumber: item.tokenNumber,
      formattedToken: formatTokenNumber(item.tokenNumber, targetSession),
      position: idx + 1,
      estimatedWaitMinutes: (idx + (inProgress ? 1 : 0)) * avgConsultTime,
    })),
    completedTokens: completedList.map((item) => ({
      tokenNumber: item.tokenNumber,
      formattedToken: formatTokenNumber(item.tokenNumber, targetSession),
    })),
    updatedAt: new Date().toISOString(),
  };
};

/**
 * Computes a specific patient's position and estimated wait time within their date & session.
 */
const getPatientQueuePosition = async ({ date, session, mobile, tokenNumber }) => {
  const targetDate = date || getTodayIST();
  const settings = await getClinicSettings();
  const avgConsultTime = settings.averageConsultationTime || 10;

  const query = { appointmentDate: targetDate };
  if (isValidSession(session)) {
    query.session = session;
  }

  if (mobile) {
    query.mobile = mobile;
  } else if (tokenNumber !== undefined && tokenNumber !== null && tokenNumber !== '') {
    const raw = String(tokenNumber).trim().toUpperCase();
    if (raw.startsWith('M') && !query.session) {
      query.session = 'morning';
      query.tokenNumber = Number(raw.slice(1));
    } else if (raw.startsWith('E') && !query.session) {
      query.session = 'evening';
      query.tokenNumber = Number(raw.slice(1));
    } else {
      query.tokenNumber = Number(raw.replace(/^[ME]/, ''));
    }
  } else {
    const err = new Error('Please provide mobile number or token number');
    err.statusCode = 400;
    throw err;
  }

  const matchingAppointments = await Appointment.find(query)
    .sort({ createdAt: -1 })
    .lean();

  if (!matchingAppointments.length) {
    return null;
  }

  const appointment =
    matchingAppointments.find((a) => a.status === 'In Progress' || a.status === 'Waiting') ||
    matchingAppointments[0];

  const aptSession = appointment.session || 'morning';

  const [inProgress, waitingAheadCount, waitingTotalCount] = await Promise.all([
    Appointment.findOne({
      appointmentDate: targetDate,
      session: aptSession,
      status: 'In Progress',
    })
      .select('tokenNumber')
      .lean(),
    appointment.status === 'Waiting'
      ? Appointment.countDocuments({
          appointmentDate: targetDate,
          session: aptSession,
          status: 'Waiting',
          tokenNumber: { $lt: appointment.tokenNumber },
        })
      : Promise.resolve(0),
    Appointment.countDocuments({
      appointmentDate: targetDate,
      session: aptSession,
      status: 'Waiting',
    }),
  ]);

  let position = null;
  let estimatedWaitMinutes = 0;

  if (appointment.status === 'In Progress') {
    position = 0;
    estimatedWaitMinutes = 0;
  } else if (appointment.status === 'Waiting') {
    position = waitingAheadCount + 1;
    estimatedWaitMinutes = (waitingAheadCount + (inProgress ? 1 : 0)) * avgConsultTime;
  }

  return {
    appointmentDate: appointment.appointmentDate,
    session: aptSession,
    sessionLabel: SESSIONS[aptSession]?.label || aptSession,
    sessionTiming: SESSIONS[aptSession]?.displayTiming || '',
    tokenNumber: appointment.tokenNumber,
    formattedToken: formatTokenNumber(appointment.tokenNumber, aptSession),
    status: appointment.status,
    position,
    estimatedWaitMinutes,
    currentlyConsultingToken: inProgress
      ? formatTokenNumber(inProgress.tokenNumber, aptSession)
      : null,
    waitingTotalCount,
  };
};

module.exports = {
  getFirstNameOnly,
  getQueueSnapshot,
  getPatientQueuePosition,
};
