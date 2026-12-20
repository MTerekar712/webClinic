const express = require('express');
const { body, query } = require('express-validator');
const {
  getAvailability,
  bookAppointment,
  checkAppointment,
  getAppointmentById,
  verifyPatientTracking,
  markNotificationsRead,
} = require('../controllers/appointmentController');
const { bookingLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.get('/availability', getAvailability);

router.post(
  '/book',
  bookingLimiter,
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
  bookAppointment
);

router.get(
  '/check',
  [
    query('mobile')
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Please enter a valid 10-digit Indian mobile number.'),
    query('date')
      .optional()
      .trim()
      .matches(/^\d{4}-\d{2}-\d{2}$/)
      .withMessage('Date must be in YYYY-MM-DD format.'),
  ],
  checkAppointment
);

router.get(
  '/track',
  [
    query('bookingReference')
      .trim()
      .notEmpty()
      .withMessage('Booking reference is required.'),
    query('mobile')
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Please enter a valid 10-digit Indian mobile number.'),
  ],
  verifyPatientTracking
);

router.patch(
  '/track/notifications/read',
  [
    body('bookingReference')
      .trim()
      .notEmpty()
      .withMessage('Booking reference is required.'),
    body('mobile')
      .trim()
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Please enter a valid 10-digit Indian mobile number.'),
  ],
  markNotificationsRead
);

router.get('/:id', getAppointmentById);

module.exports = router;
