const mongoose = require('mongoose');
const crypto = require('crypto');

const generateBookingReference = () => {
  return `CLN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
};

const appointmentSchema = new mongoose.Schema({
  bookingReference: {
    type: String,
    unique: true,
    default: generateBookingReference,
    index: true,
  },
  patientName: {
    type: String,
    required: [true, 'Patient name is required'],
    trim: true,
    minlength: 2,
    maxlength: 100,
  },
  mobile: {
    type: String,
    required: [true, 'Mobile number is required'],
    trim: true,
    match: [/^[6-9]\d{9}$/, 'Please provide a valid 10-digit Indian mobile number'],
  },
  tokenNumber: {
    type: Number,
    required: true,
    min: 1,
  },
  session: {
    type: String,
    enum: ['morning', 'evening'],
    default: 'morning',
    required: true,
  },
  appointmentDate: {
    type: String,
    required: [true, 'Appointment date is required'],
    match: [/^\d{4}-\d{2}-\d{2}$/, 'Appointment date must be in YYYY-MM-DD format'],
  },
  status: {
    type: String,
    enum: ['Waiting', 'In Progress', 'Completed', 'Cancelled'],
    default: 'Waiting',
  },
  bookingSource: {
    type: String,
    enum: ['online', 'walk_in', 'doctor_assigned'],
    default: 'online',
    required: true,
  },
  bookingTime: {
    type: Date,
    default: Date.now,
  },
  whatsappStatus: {
    type: String,
    enum: ['Pending', 'Sent', 'Failed', 'Not Configured', 'Disabled'],
    default: 'Pending',
  },
  whatsappMessageId: {
    type: String,
    default: null,
  },
  whatsappError: {
    type: String,
    default: null,
  },
  lastNotifiedWaitMinutes: {
    type: Number,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Ensure token numbers are strictly unique per appointmentDate and session
appointmentSchema.index({ appointmentDate: 1, session: 1, tokenNumber: 1 }, { unique: true });

// Fast lookup for session queue and admin filtering
appointmentSchema.index({ appointmentDate: 1, session: 1, status: 1, tokenNumber: 1 });

// Prevent duplicate active bookings for the same mobile number, date, and session
appointmentSchema.index(
  { appointmentDate: 1, session: 1, mobile: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['Waiting', 'In Progress'] },
    },
  }
);

module.exports = mongoose.model('Appointment', appointmentSchema);
