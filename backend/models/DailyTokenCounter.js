const mongoose = require('mongoose');

const dailyTokenCounterSchema = new mongoose.Schema({
  appointmentDate: {
    type: String,
    required: true,
    unique: true,
    match: [/^\d{4}-\d{2}-\d{2}$/, 'Appointment date must be in YYYY-MM-DD format'],
  },
  lastTokenNumber: {
    type: Number,
    required: true,
    default: 0,
    min: 0,
  },
});

module.exports = mongoose.model('DailyTokenCounter', dailyTokenCounterSchema);
