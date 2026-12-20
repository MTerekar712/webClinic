const Appointment = require('../models/Appointment');
const { getQueueSnapshot, getPatientQueuePosition } = require('../services/queueService');
const {
  registerPatientEmitter,
  getNotificationsForAppointment,
} = require('../services/notificationService');
const { getTodayIST, isValidDateString } = require('../utils/dateUtils');
const { isValidSession, getDefaultActiveSessionIST } = require('../utils/sessionUtils');

let ioInstance = null;

const getRoomName = (dateStr, session) => `queue:${dateStr}:${session}`;

const initSocket = (io) => {
  ioInstance = io;

  registerPatientEmitter((appointmentId, eventName, payload) => {
    if (!ioInstance) return;
    ioInstance.to(`patient:${appointmentId}`).emit(eventName, payload);
  });

  io.on('connection', async (socket) => {
    const requestedDate = socket.handshake.query?.date;
    const requestedSession = socket.handshake.query?.session;
    const targetDate =
      requestedDate && isValidDateString(requestedDate) ? requestedDate : getTodayIST();
    const targetSession = isValidSession(requestedSession)
      ? requestedSession
      : getDefaultActiveSessionIST();

    socket.join(getRoomName(targetDate, targetSession));

    // Register event listeners synchronously before any async work so early emits are never missed
    socket.on('queue:subscribe', async (payload) => {
      const dateStr = typeof payload === 'string' ? payload : payload?.date;
      const sessionStr = typeof payload === 'object' ? payload?.session : undefined;

      const validDate = dateStr && isValidDateString(dateStr) ? dateStr : getTodayIST();
      const validSession = isValidSession(sessionStr)
        ? sessionStr
        : getDefaultActiveSessionIST();

      for (const room of socket.rooms) {
        if (room.startsWith('queue:')) {
          socket.leave(room);
        }
      }
      socket.join(getRoomName(validDate, validSession));

      try {
        const snapshot = await getQueueSnapshot(validDate, validSession);
        socket.emit('queue:updated', snapshot);
      } catch (err) {
        console.error('Error sending subscribed queue snapshot:', err.message);
      }
    });

    socket.on('patient:subscribe', async ({ bookingReference, mobile } = {}) => {
      try {
        if (!bookingReference || !mobile) return;
        const appointment = await Appointment.findOne({
          bookingReference: String(bookingReference).trim().toUpperCase(),
          mobile: String(mobile).trim(),
        }).lean();

        if (!appointment) {
          socket.emit('patient:error', {
            message: 'Verification failed for real-time tracking.',
          });
          return;
        }

        for (const room of socket.rooms) {
          if (room.startsWith('patient:')) {
            socket.leave(room);
          }
        }

        socket.join(`patient:${appointment._id.toString()}`);

        const [positionData, notifData] = await Promise.all([
          getPatientQueuePosition({
            date: appointment.appointmentDate,
            session: appointment.session || 'morning',
            tokenNumber: appointment.tokenNumber,
          }),
          getNotificationsForAppointment(appointment._id),
        ]);

        socket.emit('patient:sync', {
          position: positionData,
          notifications: notifData.notifications,
          unreadCount: notifData.unreadCount,
        });
      } catch (err) {
        console.error('Error in patient:subscribe:', err.message);
      }
    });

    try {
      const snapshot = await getQueueSnapshot(targetDate, targetSession);
      socket.emit('queue:updated', snapshot);
    } catch (err) {
      console.error('Error sending initial queue snapshot:', err.message);
    }
  });

  return io;
};

/**
 * Broadcasts updated queue snapshot to all clients watching `appointmentDate` & `session`
 * as well as an admin-level event.
 */
const emitQueueUpdate = async (appointmentDate, session) => {
  if (!ioInstance) return;
  try {
    const targetDate = appointmentDate || getTodayIST();
    const targetSession = isValidSession(session) ? session : getDefaultActiveSessionIST();
    const snapshot = await getQueueSnapshot(targetDate, targetSession);
    ioInstance.to(getRoomName(targetDate, targetSession)).emit('queue:updated', snapshot);
    ioInstance.emit('admin:queue-changed', {
      appointmentDate: targetDate,
      session: targetSession,
    });
  } catch (err) {
    console.error('Failed to emit queue update:', err.message);
  }
};

const emitSettingsUpdate = (settings) => {
  if (!ioInstance) return;
  ioInstance.emit('settings:updated', settings);
};

module.exports = {
  initSocket,
  emitQueueUpdate,
  emitSettingsUpdate,
};
