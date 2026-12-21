const express = require('express');
const { body } = require('express-validator');
const {
  login,
  getProfile,
  changePassword,
  getDashboard,
  getAppointments,
  createManualBooking,
  updateAppointmentDetails,
  updateAppointmentStatus,
  getReports,
} = require('../controllers/adminController');
const { updateSettings } = require('../controllers/settingsController');
const { protectAdmin } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');
const { WEEKDAYS } = require('../utils/dateUtils');

const router = express.Router();

router.post(
  '/login',
  authLimiter,
  [
    body('identifier').trim().notEmpty().withMessage('Email or username is required.'),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  login
);

// All routes below require valid Admin JWT
router.use(protectAdmin);

router.get('/profile', getProfile);
router.put(
  '/change-password',
  [
    body('currentPassword').notEmpty().withMessage('Current password is required.'),
    body('newPassword')
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters long.'),
  ],
  changePassword
);
router.get('/dashboard', getDashboard);
router.get('/appointments', getAppointments);

router.post(
  '/appointments/manual',
  [
    body('patientName')
      .trim()
      .notEmpty()
      .withMessage('Patient full name is required.')
      .isLength({ min: 2, max: 100 })
      .withMessage('Patient name must be between 2 and 100 characters.'),
    body('mobile')
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Please enter a valid 10-digit Indian mobile number.'),
    body('appointmentDate')
      .trim()
      .matches(/^\d{4}-\d{2}-\d{2}$/)
      .withMessage('Appointment date must be in YYYY-MM-DD format.'),
    body('session')
      .trim()
      .toLowerCase()
      .isIn(['morning', 'evening'])
      .withMessage('Please select either Morning or Evening session.'),
  ],
  createManualBooking
);

router.patch(
  '/appointments/:id',
  [
    body('patientName')
      .optional()
      .trim()
      .isLength({ min: 2, max: 100 })
      .withMessage('Patient name must be between 2 and 100 characters.'),
    body('mobile')
      .optional()
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Please enter a valid 10-digit Indian mobile number.'),
  ],
  updateAppointmentDetails
);

router.patch(
  '/appointments/:id/status',
  [
    body('status')
      .isIn(['Waiting', 'In Progress', 'Completed', 'Cancelled'])
      .withMessage('Invalid appointment status.'),
  ],
  updateAppointmentStatus
);

router.get('/reports', getReports);

router.put(
  '/settings',
  [
    body('clinicName').optional().trim().notEmpty().withMessage('Clinic name cannot be empty.'),
    body('doctorName').optional().trim().notEmpty().withMessage('Doctor name cannot be empty.'),
    body('specialization')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Specialization cannot be empty.'),
    body('qualification')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Qualification cannot be empty.'),
    body('address').optional().trim().notEmpty().withMessage('Address cannot be empty.'),
    body('contactNumber')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Contact number cannot be empty.'),
    body('dailyTokenLimit')
      .optional()
      .isInt({ min: 1, max: 500 })
      .withMessage('Daily token limit must be between 1 and 500.'),
    body('morningTokenLimit')
      .optional()
      .isInt({ min: 1, max: 500 })
      .withMessage('Morning token limit must be between 1 and 500.'),
    body('eveningTokenLimit')
      .optional()
      .isInt({ min: 1, max: 500 })
      .withMessage('Evening token limit must be between 1 and 500.'),
    body('averageConsultationTime')
      .optional()
      .isInt({ min: 1, max: 120 })
      .withMessage('Average consultation time must be between 1 and 120 minutes.'),
    body('workingDays')
      .optional()
      .isArray({ min: 1 })
      .withMessage('Select at least one working day.')
      .custom((days) => days.every((d) => WEEKDAYS.includes(d)))
      .withMessage('Working days contain invalid weekday names.'),
    body('bookingEnabled').optional().isBoolean(),
    body('futureBookingEnabled').optional().isBoolean(),
  ],
  updateSettings
);

module.exports = router;
