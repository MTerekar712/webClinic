const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const Admin = require('../models/Admin');
const Appointment = require('../models/Appointment');
const { getClinicSettings } = require('../services/settingsService');
const { evaluateAndNotifyQueuePatients } = require('../services/notificationService');
const { emitQueueUpdate } = require('../sockets/queueSocket');
const {
  getTodayIST,
  getOffsetDateIST,
  isValidDateString,
  formatTokenNumber,
} = require('../utils/dateUtils');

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

exports.getDashboard = async (req, res, next) => {
  try {
    const today = getTodayIST();

    const [todayAppointments, upcomingFutureCount, settings] = await Promise.all([
      Appointment.find({ appointmentDate: today }).sort({ tokenNumber: 1 }).lean(),
      Appointment.countDocuments({
        appointmentDate: { $gt: today },
        status: { $in: ['Waiting', 'In Progress'] },
      }),
      getClinicSettings(),
    ]);

    const waiting = todayAppointments.filter((a) => a.status === 'Waiting');
    const inProgress = todayAppointments.find((a) => a.status === 'In Progress') || null;
    const completed = todayAppointments.filter((a) => a.status === 'Completed');
    const cancelled = todayAppointments.filter((a) => a.status === 'Cancelled');

    return res.json({
      success: true,
      data: {
        today,
        stats: {
          todayTotal: todayAppointments.length,
          waiting: waiting.length,
          inProgress: inProgress ? 1 : 0,
          completed: completed.length,
          cancelled: cancelled.length,
          upcomingFuture: upcomingFutureCount,
        },
        currentlyConsulting: inProgress
          ? {
              ...inProgress,
              formattedToken: formatTokenNumber(inProgress.tokenNumber),
            }
          : null,
        nextWaiting:
          waiting.length > 0
            ? {
                ...waiting[0],
                formattedToken: formatTokenNumber(waiting[0].tokenNumber),
              }
            : null,
        dailyTokenLimit: settings.dailyTokenLimit,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getAppointments = async (req, res, next) => {
  try {
    const { date, status, search, page = 1, limit = 100 } = req.query;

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

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const numericSearch = Number(search.trim());
      const orConditions = [{ patientName: regex }, { mobile: regex }];
      if (!Number.isNaN(numericSearch) && Number.isInteger(numericSearch)) {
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
        .sort({ appointmentDate: -1, tokenNumber: 1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Appointment.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: appointments.map((apt) => ({
        ...apt,
        formattedToken: formatTokenNumber(apt.tokenNumber),
      })),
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

    // Enforce single "In Progress" appointment at a time for the single doctor
    if (status === 'In Progress') {
      const existingInProgress = await Appointment.findOne({
        appointmentDate: appointment.appointmentDate,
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
              existingInProgress.tokenNumber
            )} is currently In Progress. Complete or cancel it first.`,
          });
        }
      }
    }

    appointment.status = status;
    await appointment.save();

    await evaluateAndNotifyQueuePatients(appointment.appointmentDate, appointment._id);
    await emitQueueUpdate(appointment.appointmentDate);

    return res.json({
      success: true,
      message: `Token ${formatTokenNumber(appointment.tokenNumber)} marked as ${status}.`,
      data: {
        ...appointment.toObject(),
        formattedToken: formatTokenNumber(appointment.tokenNumber),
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
      .sort({ appointmentDate: 1, tokenNumber: 1 })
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
      uniquePatients: 0,
    };

    const dailyMap = new Map();

    for (const apt of appointments) {
      uniqueMobiles.add(apt.mobile);
      if (apt.status === 'Completed') summary.completed += 1;
      else if (apt.status === 'Cancelled') summary.cancelled += 1;
      else if (apt.status === 'Waiting') summary.waiting += 1;
      else if (apt.status === 'In Progress') summary.inProgress += 1;

      if (!dailyMap.has(apt.appointmentDate)) {
        dailyMap.set(apt.appointmentDate, {
          date: apt.appointmentDate,
          total: 0,
          completed: 0,
          cancelled: 0,
          waiting: 0,
          inProgress: 0,
        });
      }

      const dayRow = dailyMap.get(apt.appointmentDate);
      dayRow.total += 1;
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
        'Token Number',
        'Patient Name',
        'Mobile',
        'Status',
        'Booking Time',
      ];
      const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const rows = appointments.map((apt) =>
        [
          apt.appointmentDate,
          formatTokenNumber(apt.tokenNumber),
          apt.patientName,
          apt.mobile,
          apt.status,
          new Date(apt.bookingTime).toISOString(),
        ]
          .map(escapeCsv)
          .join(',')
      );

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
