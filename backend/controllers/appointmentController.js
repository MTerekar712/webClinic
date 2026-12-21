const { validationResult } = require('express-validator');
const Appointment = require('../models/Appointment');
const Notification = require('../models/Notification');
const { getClinicSettings } = require('../services/settingsService');
const { getSessionAvailability } = require('../services/tokenService');
const {
  formatAppointmentResponse,
  createAppointmentBooking,
} = require('../services/bookingService');
const { getPatientQueuePosition } = require('../services/queueService');
const { getNotificationsForAppointment } = require('../services/notificationService');
const {
  getTodayIST,
  isValidDateString,
  isPastDateIST,
  getWeekdayIST,
} = require('../utils/dateUtils');
const { validateSessionBookingWindow } = require('../utils/sessionUtils');

exports.getAvailability = async (req, res, next) => {
  try {
    const targetDate = (req.query.date || getTodayIST()).trim();
    if (!isValidDateString(targetDate)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format. Use YYYY-MM-DD.',
      });
    }

    const settings = await getClinicSettings();
    const avg = settings.averageConsultationTime || 10;
    const todayIST = getTodayIST();
    const weekday = getWeekdayIST(targetDate);
    const isWorkingDay = settings.workingDays.includes(weekday);
    const isPast = isPastDateIST(targetDate);
    const futureBlocked = targetDate > todayIST && !settings.futureBookingEnabled;

    const [morningAvail, eveningAvail] = await Promise.all([
      getSessionAvailability(targetDate, 'morning', settings),
      getSessionAvailability(targetDate, 'evening', settings),
    ]);

    const buildSessionStatus = (avail, sessionKey) => {
      const windowCheck = validateSessionBookingWindow(targetDate, sessionKey);
      let isOpen =
        settings.bookingEnabled &&
        !isPast &&
        !futureBlocked &&
        isWorkingDay &&
        windowCheck.valid &&
        avail.availableTokens > 0;

      let closedReason = '';
      if (!settings.bookingEnabled) closedReason = 'Online bookings are paused.';
      else if (isPast) closedReason = 'Past dates cannot be booked.';
      else if (futureBlocked) closedReason = 'Future bookings are disabled.';
      else if (!isWorkingDay) closedReason = `Clinic is closed on ${weekday}s.`;
      else if (!windowCheck.valid) closedReason = windowCheck.message;
      else if (avail.availableTokens <= 0) closedReason = 'Session capacity is full.';

      return {
        ...avail,
        isOpen,
        closedReason,
      };
    };

    return res.json({
      success: true,
      data: {
        date: targetDate,
        weekday,
        isWorkingDay,
        averageConsultationTime: avg,
        morning: buildSessionStatus(morningAvail, 'morning'),
        evening: buildSessionStatus(eveningAvail, 'evening'),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.bookAppointment = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
        errors: errors.array(),
      });
    }

    const data = await createAppointmentBooking({
      patientName: req.body.patientName.trim(),
      mobile: req.body.mobile.trim(),
      appointmentDate: req.body.appointmentDate.trim(),
      session: String(req.body.session || '').trim().toLowerCase(),
      bookingSource: 'online',
      isManualAdmin: false,
    });

    return res.status(201).json({
      success: true,
      message: 'Appointment token booked successfully.',
      data,
    });
  } catch (err) {
    next(err);
  }
};

exports.checkAppointment = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
      });
    }

    const mobile = req.query.mobile.trim();
    const date = (req.query.date || getTodayIST()).trim();

    if (!isValidDateString(date)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format. Use YYYY-MM-DD.',
      });
    }

    const settings = await getClinicSettings();
    const appointments = await Appointment.find({
      mobile,
      appointmentDate: date,
    }).sort({ createdAt: -1 });

    if (!appointments.length) {
      return res.status(404).json({
        success: false,
        message: 'No booking found for this mobile number and date.',
      });
    }

    return res.json({
      success: true,
      data: appointments.map((apt) => formatAppointmentResponse(apt, settings)),
    });
  } catch (err) {
    next(err);
  }
};

exports.getAppointmentById = async (req, res, next) => {
  try {
    const [appointment, settings] = await Promise.all([
      Appointment.findById(req.params.id),
      getClinicSettings(),
    ]);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    return res.json({
      success: true,
      data: formatAppointmentResponse(appointment, settings),
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyPatientTracking = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
      });
    }

    const bookingReference = req.query.bookingReference.trim().toUpperCase();
    const mobile = req.query.mobile.trim();

    const [appointment, settings] = await Promise.all([
      Appointment.findOne({ bookingReference, mobile }),
      getClinicSettings(),
    ]);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Invalid booking reference or mobile number.',
      });
    }

    const [positionData, notifData] = await Promise.all([
      getPatientQueuePosition({
        date: appointment.appointmentDate,
        session: appointment.session || 'morning',
        tokenNumber: appointment.tokenNumber,
      }),
      getNotificationsForAppointment(appointment._id),
    ]);

    return res.json({
      success: true,
      data: {
        appointment: formatAppointmentResponse(appointment, settings),
        position: positionData,
        notifications: notifData.notifications,
        unreadCount: notifData.unreadCount,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.markNotificationsRead = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
      });
    }

    const bookingReference = req.body.bookingReference.trim().toUpperCase();
    const mobile = req.body.mobile.trim();
    const { notificationId } = req.body;

    const appointment = await Appointment.findOne({ bookingReference, mobile }).select('_id');
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Invalid booking reference or mobile number.',
      });
    }

    const filter = { appointmentId: appointment._id, isRead: false };
    if (notificationId) {
      filter._id = notificationId;
    }

    await Notification.updateMany(filter, { $set: { isRead: true } });
    const notifData = await getNotificationsForAppointment(appointment._id);

    return res.json({
      success: true,
      data: notifData,
    });
  } catch (err) {
    next(err);
  }
};
