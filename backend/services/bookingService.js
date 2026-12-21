const Appointment = require('../models/Appointment');
const Patient = require('../models/Patient');
const { getClinicSettings } = require('./settingsService');
const { allocateNextToken } = require('./tokenService');
const { evaluateAndNotifyQueuePatients } = require('./notificationService');
const { emitQueueUpdate } = require('../sockets/queueSocket');
const {
  getTodayIST,
  isValidDateString,
  isPastDateIST,
  getWeekdayIST,
  formatTokenNumber,
  formatReadableDateIST,
} = require('../utils/dateUtils');
const {
  SESSIONS,
  isValidSession,
  getSessionCapacity,
  validateSessionBookingWindow,
} = require('../utils/sessionUtils');

const formatAppointmentResponse = (doc, settings) => {
  const session = doc.session || 'morning';
  const sessionCfg = SESSIONS[session] || SESSIONS.morning;
  return {
    id: doc._id,
    bookingReference: doc.bookingReference,
    trackingPath: `/track/${doc.bookingReference}`,
    patientName: doc.patientName,
    mobile: doc.mobile,
    tokenNumber: doc.tokenNumber,
    session,
    sessionLabel: sessionCfg.label,
    sessionTiming: sessionCfg.displayTiming,
    formattedToken: formatTokenNumber(doc.tokenNumber, session),
    appointmentDate: doc.appointmentDate,
    readableDate: formatReadableDateIST(doc.appointmentDate),
    status: doc.status,
    bookingSource: doc.bookingSource || 'online',
    bookingTime: doc.bookingTime,
    createdAt: doc.createdAt,
    clinic: settings
      ? {
          clinicName: settings.clinicName,
          doctorName: settings.doctorName,
          address: settings.address,
          contactNumber: settings.contactNumber,
          googleMapsUrl: settings.googleMapsUrl,
          morningStartTime: settings.morningStartTime || '11:00',
          morningEndTime: settings.morningEndTime || '14:30',
          eveningStartTime: settings.eveningStartTime || '18:30',
          eveningEndTime: settings.eveningEndTime || '22:30',
        }
      : undefined,
  };
};

/**
 * Shared concurrency-safe booking logic used by both online patient bookings
 * and admin manual token assignments (walk_in / doctor_assigned).
 */
const createAppointmentBooking = async ({
  patientName,
  mobile,
  appointmentDate,
  session,
  bookingSource = 'online',
  isManualAdmin = false,
}) => {
  if (!isValidDateString(appointmentDate)) {
    const err = new Error('Invalid appointment date format. Use YYYY-MM-DD.');
    err.statusCode = 400;
    throw err;
  }

  if (!isValidSession(session)) {
    const err = new Error('Please select a valid session: morning or evening.');
    err.statusCode = 400;
    throw err;
  }

  const settings = await getClinicSettings();

  if (!isManualAdmin && !settings.bookingEnabled) {
    const err = new Error('Online token bookings are currently paused by the clinic.');
    err.statusCode = 403;
    throw err;
  }

  const todayIST = getTodayIST();
  if (isPastDateIST(appointmentDate)) {
    const err = new Error('Past dates cannot be selected for booking.');
    err.statusCode = 400;
    throw err;
  }

  if (!isManualAdmin && appointmentDate > todayIST && !settings.futureBookingEnabled) {
    const err = new Error('Future date bookings are currently disabled. Please book for today.');
    err.statusCode = 403;
    throw err;
  }

  const weekday = getWeekdayIST(appointmentDate);
  if (!settings.workingDays.includes(weekday)) {
    const err = new Error(
      `The clinic is closed on ${weekday}s. Please select a working day.`
    );
    err.statusCode = 400;
    throw err;
  }

  const windowCheck = validateSessionBookingWindow(appointmentDate, session);
  if (!windowCheck.valid) {
    const err = new Error(windowCheck.message);
    err.statusCode = 400;
    throw err;
  }

  // Prevent duplicate active bookings for the same mobile number, date, and session
  const existingActive = await Appointment.findOne({
    appointmentDate,
    session,
    mobile,
    status: { $in: ['Waiting', 'In Progress'] },
  });

  if (existingActive) {
    const err = new Error(
      `An active token (Token ${formatTokenNumber(
        existingActive.tokenNumber,
        session
      )}) is already booked for this mobile number in the ${SESSIONS[session].label} on ${formatReadableDateIST(
        appointmentDate
      )}.`
    );
    err.statusCode = 409;
    err.existingAppointmentId = existingActive._id;
    throw err;
  }

  await Patient.findOneAndUpdate(
    { mobile },
    { name: patientName },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const sessionCapacity = getSessionCapacity(session, settings);
  const tokenNumber = await allocateNextToken(appointmentDate, session, sessionCapacity);

  const [aheadWaitingCount, hasInProgress] = await Promise.all([
    Appointment.countDocuments({
      appointmentDate,
      session,
      status: 'Waiting',
      tokenNumber: { $lt: tokenNumber },
    }),
    Appointment.exists({ appointmentDate, session, status: 'In Progress' }),
  ]);
  const initialWaitMinutes =
    (aheadWaitingCount + (hasInProgress ? 1 : 0)) * (settings.averageConsultationTime || 10);

  let appointment;
  try {
    appointment = await Appointment.create({
      patientName,
      mobile,
      tokenNumber,
      session,
      appointmentDate,
      status: 'Waiting',
      bookingSource,
      lastNotifiedWaitMinutes: initialWaitMinutes,
    });
  } catch (err) {
    if (err.code === 11000) {
      const dupErr = new Error(
        'Duplicate booking detected for this mobile number, date, and session.'
      );
      dupErr.statusCode = 409;
      throw dupErr;
    }
    throw err;
  }

  await evaluateAndNotifyQueuePatients(appointmentDate, session);
  await emitQueueUpdate(appointmentDate, session);

  return formatAppointmentResponse(appointment, settings);
};

module.exports = {
  formatAppointmentResponse,
  createAppointmentBooking,
};
