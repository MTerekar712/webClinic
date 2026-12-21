const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const Admin = require('../models/Admin');
const Appointment = require('../models/Appointment');
const Patient = require('../models/Patient');
const { getClinicSettings } = require('../services/settingsService');
const { getSessionAvailability } = require('../services/tokenService');
const { createAppointmentBooking } = require('../services/bookingService');
const { evaluateAndNotifyQueuePatients } = require('../services/notificationService');
const { emitQueueUpdate } = require('../sockets/queueSocket');
const {
  getTodayIST,
  getOffsetDateIST,
  isValidDateString,
  formatTokenNumber,
} = require('../utils/dateUtils');
const { isValidSession } = require('../utils/sessionUtils');

const signToken = (adminId) => {
  return jwt.sign({ id: adminId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
      });
    }

    const identifier = req.body.identifier.trim().toLowerCase();
    const { password } = req.body;

    const admin = await Admin.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select('+password');

    if (!admin || !(await admin.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username/email or password.',
      });
    }

    const token = signToken(admin._id);

    return res.json({
      success: true,
      token,
      admin: {
        id: admin._id,
        username: admin.username,
        email: admin.email,
        createdAt: admin.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getProfile = async (req, res) => {
  return res.json({
    success: true,
    admin: req.admin,
  });
};

exports.changePassword = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
      });
    }

    const { currentPassword, newPassword } = req.body;
    const admin = await Admin.findById(req.admin._id).select('+password');
    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Admin account not found.',
      });
    }

    const isMatch = await admin.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    admin.password = newPassword; // Hashed via pre('save') bcrypt hook
    await admin.save();

    return res.json({
      success: true,
      message: 'Admin password updated successfully.',
    });
  } catch (err) {
    next(err);
  }
};

const buildSessionSummary = (appointments, availability) => {
  const waiting = appointments.filter((a) => a.status === 'Waiting');
  const inProgress = appointments.find((a) => a.status === 'In Progress') || null;
  const completed = appointments.filter((a) => a.status === 'Completed');
  const cancelled = appointments.filter((a) => a.status === 'Cancelled');

  return {
    session: availability.session,
    label: availability.label,
    displayTiming: availability.displayTiming,
    capacity: availability.capacity,
    availableTokens: availability.availableTokens,
    totalBookings: appointments.length,
    waiting: waiting.length,
    inProgress: inProgress ? 1 : 0,
    completed: completed.length,
    cancelled: cancelled.length,
    currentlyConsulting: inProgress
      ? {
          ...inProgress,
          formattedToken: formatTokenNumber(inProgress.tokenNumber, availability.session),
        }
      : null,
    nextWaiting:
      waiting.length > 0
        ? {
            ...waiting[0],
            formattedToken: formatTokenNumber(waiting[0].tokenNumber, availability.session),
          }
        : null,
  };
};

exports.getDashboard = async (req, res, next) => {
  try {
    const targetDate =
      req.query.date && isValidDateString(req.query.date) ? req.query.date : getTodayIST();
    const today = getTodayIST();

    const [dateAppointments, upcomingFutureCount, settings] = await Promise.all([
      Appointment.find({ appointmentDate: targetDate })
        .select('-whatsappStatus -whatsappMessageId -whatsappError')
        .sort({ tokenNumber: 1 })
        .lean(),
      Appointment.countDocuments({
        appointmentDate: { $gt: today },
        status: { $in: ['Waiting', 'In Progress'] },
      }),
      getClinicSettings(),
    ]);

    const avg = settings.averageConsultationTime || 10;
    const [morningAvail, eveningAvail] = await Promise.all([
      getSessionAvailability(targetDate, 'morning', settings),
      getSessionAvailability(targetDate, 'evening', settings),
    ]);

    const morningApts = dateAppointments.filter((a) => (a.session || 'morning') === 'morning');
    const eveningApts = dateAppointments.filter((a) => a.session === 'evening');

    const morningSummary = buildSessionSummary(morningApts, morningAvail);
    const eveningSummary = buildSessionSummary(eveningApts, eveningAvail);

    return res.json({
      success: true,
      data: {
        date: targetDate,
        today,
        averageConsultationTime: avg,
        upcomingFuture: upcomingFutureCount,
        morning: morningSummary,
        evening: eveningSummary,
        // Backward-compatible aggregate stats
        stats: {
          todayTotal: dateAppointments.length,
          waiting: morningSummary.waiting + eveningSummary.waiting,
          inProgress: morningSummary.inProgress + eveningSummary.inProgress,
          completed: morningSummary.completed + eveningSummary.completed,
          cancelled: morningSummary.cancelled + eveningSummary.cancelled,
          upcomingFuture: upcomingFutureCount,
        },
        currentlyConsulting: morningSummary.currentlyConsulting || eveningSummary.currentlyConsulting,
        nextWaiting: morningSummary.nextWaiting || eveningSummary.nextWaiting,
        dailyTokenLimit: morningSummary.capacity + eveningSummary.capacity,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getAppointments = async (req, res, next) => {
  try {
    const { date, session, status, search, page = 1, limit = 100 } = req.query;

    const filter = {};
    if (date && date !== 'all') {
      if (!isValidDateString(date)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date filter. Use YYYY-MM-DD.',
        });
      }
      filter.appointmentDate = date;
    }

    if (session && session !== 'all') {
      if (!isValidSession(session)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid session filter. Use morning or evening.',
        });
      }
      filter.session = session;
    }

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (search && search.trim()) {
      const cleaned = search.trim();
      const escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const numericPart = cleaned.replace(/^[MEme]/, '');
      const numericSearch = Number(numericPart);
      const orConditions = [{ patientName: regex }, { mobile: regex }, { bookingReference: regex }];
      if (numericPart && !Number.isNaN(numericSearch) && Number.isInteger(numericSearch)) {
        orConditions.push({ tokenNumber: numericSearch });
      }
      filter.$or = orConditions;
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(200, Math.max(1, Number(limit) || 100));
    const skip = (pageNum - 1) * limitNum;

    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .select('-whatsappStatus -whatsappMessageId -whatsappError')
        .sort({ appointmentDate: -1, session: 1, tokenNumber: 1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Appointment.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: appointments.map((apt) => {
        const s = apt.session || 'morning';
        return {
          ...apt,
          session: s,
          bookingSource: apt.bookingSource || 'online',
          formattedToken: formatTokenNumber(apt.tokenNumber, s),
        };
      }),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.createManualBooking = async (req, res, next) => {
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
      isManualAdmin: true,
    });

    return res.status(201).json({
      success: true,
      message: 'Token successfully assigned!',
      data,
    });
  } catch (err) {
    next(err);
  }
};

exports.updateAppointmentDetails = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
      });
    }

    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    const newName = req.body.patientName !== undefined ? req.body.patientName.trim() : appointment.patientName;
    const newMobile = req.body.mobile !== undefined ? req.body.mobile.trim() : appointment.mobile;
    const aptSession = appointment.session || 'morning';

    if (
      newMobile !== appointment.mobile &&
      (appointment.status === 'Waiting' || appointment.status === 'In Progress')
    ) {
      const conflict = await Appointment.findOne({
        appointmentDate: appointment.appointmentDate,
        session: aptSession,
        mobile: newMobile,
        status: { $in: ['Waiting', 'In Progress'] },
        _id: { $ne: appointment._id },
      });
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: `Mobile ${newMobile} already has an active token (${formatTokenNumber(
            conflict.tokenNumber,
            aptSession
          )}) in this session.`,
        });
      }
    }

    appointment.patientName = newName;
    appointment.mobile = newMobile;
    await appointment.save();

    await Patient.findOneAndUpdate(
      { mobile: newMobile },
      { name: newName },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await emitQueueUpdate(appointment.appointmentDate, aptSession);

    return res.json({
      success: true,
      message: `Token ${formatTokenNumber(appointment.tokenNumber, aptSession)} updated successfully.`,
      data: {
        ...appointment.toObject(),
        session: aptSession,
        bookingSource: appointment.bookingSource || 'online',
        formattedToken: formatTokenNumber(appointment.tokenNumber, aptSession),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.updateAppointmentStatus = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
      });
    }

    const { status, autoCompleteCurrent } = req.body;
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found.',
      });
    }

    const aptSession = appointment.session || 'morning';

    // Enforce single "In Progress" appointment per date & session
    if (status === 'In Progress') {
      const existingInProgress = await Appointment.findOne({
        appointmentDate: appointment.appointmentDate,
        session: aptSession,
        status: 'In Progress',
        _id: { $ne: appointment._id },
      });

      if (existingInProgress) {
        if (autoCompleteCurrent) {
          existingInProgress.status = 'Completed';
          await existingInProgress.save();
        } else {
          return res.status(409).json({
            success: false,
            message: `Token ${formatTokenNumber(
              existingInProgress.tokenNumber,
              aptSession
            )} is currently In Progress in this session. Complete or cancel it first.`,
          });
        }
      }
    }

    appointment.status = status;
    await appointment.save();

    await evaluateAndNotifyQueuePatients(appointment.appointmentDate, aptSession, appointment._id);
    await emitQueueUpdate(appointment.appointmentDate, aptSession);

    return res.json({
      success: true,
      message: `Token ${formatTokenNumber(appointment.tokenNumber, aptSession)} marked as ${status}.`,
      data: {
        ...appointment.toObject(),
        session: aptSession,
        formattedToken: formatTokenNumber(appointment.tokenNumber, aptSession),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getReports = async (req, res, next) => {
  try {
    const { range = 'daily', startDate, endDate, format = 'json' } = req.query;
    const today = getTodayIST();

    let fromDate = today;
    let toDate = today;

    if (range === 'weekly') {
      fromDate = getOffsetDateIST(-6);
      toDate = today;
    } else if (range === 'monthly') {
      fromDate = getOffsetDateIST(-29);
      toDate = today;
    } else if (range === 'custom' && startDate && endDate) {
      if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid startDate or endDate. Use YYYY-MM-DD.',
        });
      }
      fromDate = startDate <= endDate ? startDate : endDate;
      toDate = startDate <= endDate ? endDate : startDate;
    } else if (startDate && endDate && isValidDateString(startDate) && isValidDateString(endDate)) {
      fromDate = startDate <= endDate ? startDate : endDate;
      toDate = startDate <= endDate ? endDate : startDate;
    }

    const appointments = await Appointment.find({
      appointmentDate: { $gte: fromDate, $lte: toDate },
    })
      .sort({ appointmentDate: 1, session: 1, tokenNumber: 1 })
      .lean();

    const uniqueMobiles = new Set();
    const summary = {
      fromDate,
      toDate,
      totalAppointments: appointments.length,
      completed: 0,
      cancelled: 0,
      waiting: 0,
      inProgress: 0,
      morningTotal: 0,
      eveningTotal: 0,
      uniquePatients: 0,
    };

    const dailyMap = new Map();

    for (const apt of appointments) {
      const s = apt.session || 'morning';
      uniqueMobiles.add(apt.mobile);
      if (s === 'evening') summary.eveningTotal += 1;
      else summary.morningTotal += 1;

      if (apt.status === 'Completed') summary.completed += 1;
      else if (apt.status === 'Cancelled') summary.cancelled += 1;
      else if (apt.status === 'Waiting') summary.waiting += 1;
      else if (apt.status === 'In Progress') summary.inProgress += 1;

      if (!dailyMap.has(apt.appointmentDate)) {
        dailyMap.set(apt.appointmentDate, {
          date: apt.appointmentDate,
          total: 0,
          morningTotal: 0,
          eveningTotal: 0,
          completed: 0,
          cancelled: 0,
          waiting: 0,
          inProgress: 0,
        });
      }

      const dayRow = dailyMap.get(apt.appointmentDate);
      dayRow.total += 1;
      if (s === 'evening') dayRow.eveningTotal += 1;
      else dayRow.morningTotal += 1;

      if (apt.status === 'Completed') dayRow.completed += 1;
      else if (apt.status === 'Cancelled') dayRow.cancelled += 1;
      else if (apt.status === 'Waiting') dayRow.waiting += 1;
      else if (apt.status === 'In Progress') dayRow.inProgress += 1;
    }

    summary.uniquePatients = uniqueMobiles.size;
    const dailyBreakdown = Array.from(dailyMap.values());

    if (format === 'csv') {
      const headers = [
        'Appointment Date',
        'Session',
        'Token Number',
        'Patient Name',
        'Mobile',
        'Status',
        'Booking Time',
      ];
      const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const rows = appointments.map((apt) => {
        const s = apt.session || 'morning';
        return [
          apt.appointmentDate,
          s,
          formatTokenNumber(apt.tokenNumber, s),
          apt.patientName,
          apt.mobile,
          apt.status,
          new Date(apt.bookingTime).toISOString(),
        ]
          .map(escapeCsv)
          .join(',');
      });

      const csvContent = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="clinic-report-${fromDate}-to-${toDate}.csv"`
      );
      return res.status(200).send(csvContent);
    }

    return res.json({
      success: true,
      data: {
        summary,
        dailyBreakdown,
      },
    });
  } catch (err) {
    next(err);
  }
};
