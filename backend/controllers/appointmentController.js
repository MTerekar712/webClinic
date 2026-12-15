const { validationResult } = require('express-validator');
const Appointment = require('../models/Appointment');
const Patient = require('../models/Patient');
const Notification = require('../models/Notification');
const { getClinicSettings } = require('../services/settingsService');
const { allocateNextToken } = require('../services/tokenService');
const { getPatientQueuePosition } = require('../services/queueService');
const { getNotificationsForAppointment } = require('../services/notificationService');
const { emitQueueUpdate } = require('../sockets/queueSocket');
const {
  getTodayIST,
  isValidDateString,
  isPastDateIST,
  getWeekdayIST,
  formatTokenNumber,
  formatReadableDateIST,
} = require('../utils/dateUtils');

const formatAppointmentResponse = (doc, settings) => ({
  id: doc._id,
  bookingReference: doc.bookingReference,
  trackingPath: `/track/${doc.bookingReference}`,
  patientName: doc.patientName,
  mobile: doc.mobile,
  tokenNumber: doc.tokenNumber,
  formattedToken: formatTokenNumber(doc.tokenNumber),
  appointmentDate: doc.appointmentDate,
  readableDate: formatReadableDateIST(doc.appointmentDate),
  status: doc.status,
  bookingTime: doc.bookingTime,
  createdAt: doc.createdAt,
  clinic: settings
    ? {
        clinicName: settings.clinicName,
        doctorName: settings.doctorName,
        address: settings.address,
        contactNumber: settings.contactNumber,
        openingTime: settings.openingTime,
        closingTime: settings.closingTime,
      }
    : undefined,
});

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

    const patientName = req.body.patientName.trim();
    const mobile = req.body.mobile.trim();
    const appointmentDate = req.body.appointmentDate.trim();

    if (!isValidDateString(appointmentDate)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointment date format. Use YYYY-MM-DD.',
      });
    }

    const settings = await getClinicSettings();

    if (!settings.bookingEnabled) {
      return res.status(403).json({
        success: false,
        message: 'Online token bookings are currently paused by the clinic.',
      });
    }

    const todayIST = getTodayIST();
    if (isPastDateIST(appointmentDate)) {
      return res.status(400).json({
        success: false,
        message: 'Past dates cannot be selected for booking.',
      });
    }

    if (appointmentDate > todayIST && !settings.futureBookingEnabled) {
      return res.status(403).json({
        success: false,
        message: 'Future date bookings are currently disabled. Please book for today.',
      });
    }

    const weekday = getWeekdayIST(appointmentDate);
    if (!settings.workingDays.includes(weekday)) {
      return res.status(400).json({
        success: false,
        message: `The clinic is closed on ${weekday}s. Please select a working day.`,
      });
    }

    // Prevent duplicate active bookings for the same mobile number on the same date
    const existingActive = await Appointment.findOne({
      appointmentDate,
      mobile,
      status: { $in: ['Waiting', 'In Progress'] },
    });

    if (existingActive) {
      return res.status(409).json({
        success: false,
        message: `An active token (Token ${formatTokenNumber(
          existingActive.tokenNumber
        )}) is already booked for this mobile number on ${formatReadableDateIST(
          appointmentDate
        )}.`,
        existingAppointmentId: existingActive._id,
      });
    }

    // Upsert patient record
    await Patient.findOneAndUpdate(
      { mobile },
      { name: patientName },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Concurrency-safe daily token allocation
    const tokenNumber = await allocateNextToken(appointmentDate, settings.dailyTokenLimit);

    // Calculate initial estimated wait time baseline
    const [aheadWaitingCount, hasInProgress] = await Promise.all([
      Appointment.countDocuments({
        appointmentDate,
        status: 'Waiting',
        tokenNumber: { $lt: tokenNumber },
      }),
      Appointment.exists({ appointmentDate, status: 'In Progress' }),
    ]);
    const initialWaitMinutes =
      (aheadWaitingCount + (hasInProgress ? 1 : 0)) * (settings.averageConsultationTime || 10);

    let appointment;
    try {
      appointment = await Appointment.create({
        patientName,
        mobile,
        tokenNumber,
        appointmentDate,
        status: 'Waiting',
        lastNotifiedWaitMinutes: initialWaitMinutes,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'Duplicate booking detected for this mobile number and date.',
        });
      }
      throw err;
    }

    // Broadcast live queue update
    await emitQueueUpdate(appointmentDate);

    return res.status(201).json({
      success: true,
      message: 'Appointment token booked successfully.',
      data: formatAppointmentResponse(appointment, settings),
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
