const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  appointmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment',
    required: true,
    index: true,
  },
  bookingReference: {
    type: String,
    required: true,
    index: true,
  },
  type: {
    type: String,
    enum: [
      'TURN_NOW',
      'AHEAD_20',
      'AHEAD_15',
      'AHEAD_10',
      'AHEAD_5',
      'AHEAD_3',
      'AHEAD_1',
      'TWO_AHEAD',
      'WAIT_TIME_UPDATED',
      'CANCELLED',
    ],
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  message: {
    type: String,
    required: true,
    trim: true,
  },
  eventKey: {
    type: String,
    required: true,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  channel: {
    type: String,
    enum: ['in_app', 'whatsapp', 'sms'],
    default: 'in_app',
  },
  isRead: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Prevent duplicate notifications for the exact same appointment & event
notificationSchema.index({ appointmentId: 1, eventKey: 1 }, { unique: true });

module.exports = mongoose.model('Notification', notificationSchema);
