const Appointment = require('../models/Appointment');
const { getClinicSettings } = require('./settingsService');
const { getTodayIST, formatTokenNumber } = require('../utils/dateUtils');

/**
 * Extracts only the first name for anonymized public queue display.
 */
const getFirstNameOnly = (fullName) => {
  if (!fullName || typeof fullName !== 'string') return 'Patient';
  const first = fullName.trim().split(/\s+/)[0];
  return first || 'Patient';
};

/**
 * Computes the anonymized public live queue snapshot for a given date.
 * Never exposes mobile numbers or full patient details.
 */
const getQueueSnapshot = async (dateStr) => {
  const targetDate = dateStr || getTodayIST();
  const [settings, appointments] = await Promise.all([
    getClinicSettings(),
    Appointment.find({ appointmentDate: targetDate })
      .sort({ tokenNumber: 1 })
      .select('tokenNumber patientName status bookingTime')
      .lean(),
  ]);

  const inProgress = appointments.find((a) => a.status === 'In Progress') || null;
  const waitingList = appointments.filter((a) => a.status === 'Waiting');
  const completedList = appointments.filter((a) => a.status === 'Completed');
  const cancelledList = appointments.filter((a) => a.status === 'Cancelled');

  const nextWaiting = waitingList.length > 0 ? waitingList[0] : null;
  const avgConsultTime = settings.averageConsultationTime || 10;

  return {
    date: targetDate,
    clinicName: settings.clinicName,
    doctorName: settings.doctorName,
    averageConsultationTime: avgConsultTime,
    currentlyConsulting: inProgress
      ? {
          tokenNumber: inProgress.tokenNumber,
          formattedToken: formatTokenNumber(inProgress.tokenNumber),
          patientFirstName: getFirstNameOnly(inProgress.patientName),
          status: inProgress.status,
        }
      : null,
    nextToken: nextWaiting
      ? {
          tokenNumber: nextWaiting.tokenNumber,
          formattedToken: formatTokenNumber(nextWaiting.tokenNumber),
        }
      : null,
    waitingCount: waitingList.length,
    completedCount: completedList.length,
    cancelledCount: cancelledList.length,
    totalActiveCount: waitingList.length + (inProgress ? 1 : 0) + completedList.length,
    waitingTokens: waitingList.map((item, idx) => ({
      tokenNumber: item.tokenNumber,
      formattedToken: formatTokenNumber(item.tokenNumber),
      position: idx + 1,
      estimatedWaitMinutes: (idx + (inProgress ? 1 : 0)) * avgConsultTime,
    })),
    completedTokens: completedList.map((item) => ({
      tokenNumber: item.tokenNumber,
      formattedToken: formatTokenNumber(item.tokenNumber),
    })),
    updatedAt: new Date().toISOString(),
  };
};

/**
 * Computes a specific patient's position and estimated wait time for a given date.
 * Looks up by mobile or tokenNumber without exposing other patients' info.
 */
const getPatientQueuePosition = async ({ date, mobile, tokenNumber }) => {
  const targetDate = date || getTodayIST();
  const settings = await getClinicSettings();
  const avgConsultTime = settings.averageConsultationTime || 10;

  const query = { appointmentDate: targetDate };
  if (mobile) {
    query.mobile = mobile;
  } else if (tokenNumber !== undefined && tokenNumber !== null && tokenNumber !== '') {
    query.tokenNumber = Number(tokenNumber);
  } else {
    const err = new Error('Please provide mobile number or token number');
    err.statusCode = 400;
    throw err;
  }

  // Prefer active appointment if multiple exist for same mobile (e.g. one cancelled, one waiting)
  const matchingAppointments = await Appointment.find(query)
    .sort({ createdAt: -1 })
    .lean();

  if (!matchingAppointments.length) {
    return null;
  }

  const appointment =
    matchingAppointments.find((a) => a.status === 'In Progress' || a.status === 'Waiting') ||
    matchingAppointments[0];

  const [inProgress, waitingAheadCount, waitingTotalCount] = await Promise.all([
    Appointment.findOne({ appointmentDate: targetDate, status: 'In Progress' })
      .select('tokenNumber')
      .lean(),
    appointment.status === 'Waiting'
      ? Appointment.countDocuments({
          appointmentDate: targetDate,
          status: 'Waiting',
          tokenNumber: { $lt: appointment.tokenNumber },
        })
      : Promise.resolve(0),
    Appointment.countDocuments({
      appointmentDate: targetDate,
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
    tokenNumber: appointment.tokenNumber,
    formattedToken: formatTokenNumber(appointment.tokenNumber),
    status: appointment.status,
    position,
    estimatedWaitMinutes,
    currentlyConsultingToken: inProgress ? formatTokenNumber(inProgress.tokenNumber) : null,
    waitingTotalCount,
  };
};

module.exports = {
  getFirstNameOnly,
  getQueueSnapshot,
  getPatientQueuePosition,
};
