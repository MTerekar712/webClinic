const mongoose = require('mongoose');

const dailyTokenCounterSchema = new mongoose.Schema({
  appointmentDate: {
    type: String,
    required: true,
    match: [/^\d{4}-\d{2}-\d{2}$/, 'Appointment date must be in YYYY-MM-DD format'],
  },
  session: {
    type: String,
    enum: ['morning', 'evening'],
    default: 'morning',
    required: true,
  },
  lastTokenNumber: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
  },
});

dailyTokenCounterSchema.index({ appointmentDate: 1, session: 1 }, { unique: true });

module.exports = mongoose.model('DailyTokenCounter', dailyTokenCounterSchema);
