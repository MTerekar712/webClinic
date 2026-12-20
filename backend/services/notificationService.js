const Notification = require('../models/Notification');
const Appointment = require('../models/Appointment');
const { getClinicSettings } = require('./settingsService');
const { formatTokenNumber } = require('../utils/dateUtils');

let emitToPatientFn = null;

/**
 * Registers the Socket.IO emitter callback so notificationService stays decoupled.
 */
const registerPatientEmitter = (fn) => {
  emitToPatientFn = fn;
};

/**
 * Modular channel adapters — WhatsApp & SMS adapters can be plugged in here later
 * without changing queue evaluation or controller logic.
 */
const channelAdapters = {
  in_app: async (notificationDoc) => {
    if (emitToPatientFn) {
      emitToPatientFn(notificationDoc.appointmentId.toString(), 'patient:notification', {
        id: notificationDoc._id,
        appointmentId: notificationDoc.appointmentId,
        bookingReference: notificationDoc.bookingReference,
        type: notificationDoc.type,
        title: notificationDoc.title,
        message: notificationDoc.message,
        metadata: notificationDoc.metadata,
        isRead: notificationDoc.isRead,
        createdAt: notificationDoc.createdAt,
      });
    }
  },
  // Future adapters:
  // whatsapp: async (notificationDoc, appointment) => { ... },
  // sms: async (notificationDoc, appointment) => { ... },
};

/**
 * Persists a notification in MongoDB (preventing duplicates via unique eventKey)
 * and dispatches it through active channels.
 */
const dispatchNotification = async ({
  appointment,
  type,
  title,
  message,
  eventKey,
  metadata = {},
  channels = ['in_app'],
}) => {
  try {
    const notification = await Notification.create({
      appointmentId: appointment._id,
      bookingReference: appointment.bookingReference,
      type,
      title,
      message,
      eventKey,
      metadata,
      channel: 'in_app',
    });

    for (const ch of channels) {
      if (channelAdapters[ch]) {
        await channelAdapters[ch](notification, appointment);
      }
    }

    return notification;
  } catch (err) {
    // E11000 = duplicate eventKey for this appointment -> silently skip duplicate
    if (err.code === 11000) {
      return null;
    }
    console.error('Notification dispatch error:', err.message);
    return null;
  }
};

const ADVANCE_THRESHOLDS = [
  {
    remaining: 20,
    type: 'AHEAD_20',
    eventKey: 'AHEAD_20',
    title: 'Turn Approaching — 20 Ahead',
    message: 'Your turn is approaching! 20 patients are ahead of you.',
  },
  {
    remaining: 15,
    type: 'AHEAD_15',
    eventKey: 'AHEAD_15',
    title: 'Plan to Arrive — 15 Ahead',
    message: 'Only 15 patients are ahead of you. Please plan to arrive soon.',
  },
  {
    remaining: 10,
    type: 'AHEAD_10',
    eventKey: 'AHEAD_10',
    title: 'Get Ready — 10 Ahead',
    message: 'Only 10 patients are ahead of you. Please get ready.',
  },
  {
    remaining: 5,
    type: 'AHEAD_5',
    eventKey: 'AHEAD_5',
    title: 'Almost Your Turn — 5 Ahead',
    message: 'Only 5 patients are ahead of you! Please be ready near the clinic.',
  },
];

/**
 * Evaluates all affected appointments for `appointmentDate` and `session`
 * after a status change or settings update, and dispatches deduplicated real-time notifications.
 * Remaining patients are calculated from the live queue (active Waiting + In Progress)
 * within the same date and session, never by simple token-number subtraction.
 */
const evaluateAndNotifyQueuePatients = async (
  appointmentDate,
  session = 'morning',
  changedAppointmentId = null
) => {
  const [settings, appointments] = await Promise.all([
    getClinicSettings(),
    Appointment.find({ appointmentDate, session }).sort({ tokenNumber: 1 }),
  ]);

  const avgConsultTime = settings.averageConsultationTime || 10;
  const inProgress = appointments.find((a) => a.status === 'In Progress') || null;
  const waitingList = appointments.filter((a) => a.status === 'Waiting');

  // 1. Notify the directly called appointment if it became In Progress
  //    (Do not send notifications for Cancelled or Completed appointments)
  if (changedAppointmentId) {
    const changed = appointments.find(
      (a) => a._id.toString() === changedAppointmentId.toString()
    );
    if (changed && changed.status === 'In Progress') {
      await dispatchNotification({
        appointment: changed,
        type: 'TURN_NOW',
        title: `Token ${formatTokenNumber(changed.tokenNumber, session)} — Your Turn!`,
        message: "It's your turn! Please proceed to the doctor's cabin.",
        eventKey: 'TURN_NOW',
        metadata: {
          tokenNumber: changed.tokenNumber,
          session,
          status: changed.status,
        },
      });
    }
  }

  // 2. Evaluate only Waiting patients (never Cancelled or Completed) for advance thresholds
  for (let idx = 0; idx < waitingList.length; idx++) {
    const apt = waitingList[idx];
    const patientsRemaining = idx + (inProgress ? 1 : 0);
    const estimatedWaitMinutes = patientsRemaining * avgConsultTime;

    const matchedThreshold = ADVANCE_THRESHOLDS.find((t) => t.remaining === patientsRemaining);
    if (matchedThreshold) {
      await dispatchNotification({
        appointment: apt,
        type: matchedThreshold.type,
        title: `Token ${formatTokenNumber(apt.tokenNumber, session)} — ${matchedThreshold.title}`,
        message: matchedThreshold.message,
        eventKey: matchedThreshold.eventKey,
        metadata: {
          patientsRemaining,
          estimatedWaitMinutes,
          session,
        },
      });
    }

    if (apt.lastNotifiedWaitMinutes !== estimatedWaitMinutes) {
      apt.lastNotifiedWaitMinutes = estimatedWaitMinutes;
      await apt.save();
    }
  }
};

/**
 * Fetches notification history and unread count for a verified appointment.
 */
const getNotificationsForAppointment = async (appointmentId) => {
  const notifications = await Notification.find({ appointmentId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return {
    notifications: notifications.map((n) => ({
      id: n._id,
      appointmentId: n.appointmentId,
      bookingReference: n.bookingReference,
      type: n.type,
      title: n.title,
      message: n.message,
      metadata: n.metadata,
      isRead: n.isRead,
      createdAt: n.createdAt,
    })),
    unreadCount,
  };
};

module.exports = {
  registerPatientEmitter,
  dispatchNotification,
  evaluateAndNotifyQueuePatients,
  getNotificationsForAppointment,
};
