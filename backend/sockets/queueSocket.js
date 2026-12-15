const Appointment = require('../models/Appointment');
const { getQueueSnapshot, getPatientQueuePosition } = require('../services/queueService');
const {
  registerPatientEmitter,
  getNotificationsForAppointment,
} = require('../services/notificationService');
const { getTodayIST, isValidDateString } = require('../utils/dateUtils');

let ioInstance = null;

const initSocket = (io) => {
  ioInstance = io;

  // Register patient room emitter for notificationService
  registerPatientEmitter((appointmentId, eventName, payload) => {
    if (!ioInstance) return;
    ioInstance.to(`patient:${appointmentId}`).emit(eventName, payload);
  });

  io.on('connection', async (socket) => {
    const requestedDate = socket.handshake.query?.date;
    const targetDate =
      requestedDate && isValidDateString(requestedDate) ? requestedDate : getTodayIST();

    socket.join(`queue:${targetDate}`);

    // Send immediate live snapshot upon connection
    try {
      const snapshot = await getQueueSnapshot(targetDate);
      socket.emit('queue:updated', snapshot);
    } catch (err) {
      console.error('Error sending initial queue snapshot:', err.message);
    }

    socket.on('queue:subscribe', async (dateStr) => {
      const validDate = dateStr && isValidDateString(dateStr) ? dateStr : getTodayIST();
      for (const room of socket.rooms) {
        if (room.startsWith('queue:')) {
          socket.leave(room);
        }
      }
      socket.join(`queue:${validDate}`);

      try {
        const snapshot = await getQueueSnapshot(validDate);
        socket.emit('queue:updated', snapshot);
      } catch (err) {
        console.error('Error sending subscribed queue snapshot:', err.message);
      }
    });

    // Verified patient-specific tracking subscription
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
  });

  return io;
};

/**
 * Broadcasts updated queue snapshot to all clients watching `appointmentDate`
 * as well as an admin-level event.
 */
const emitQueueUpdate = async (appointmentDate) => {
  if (!ioInstance) return;
  try {
    const targetDate = appointmentDate || getTodayIST();
    const snapshot = await getQueueSnapshot(targetDate);
    ioInstance.to(`queue:${targetDate}`).emit('queue:updated', snapshot);
    ioInstance.emit('admin:queue-changed', { appointmentDate: targetDate });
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
