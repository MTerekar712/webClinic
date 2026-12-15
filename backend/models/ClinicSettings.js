const mongoose = require('mongoose');

const clinicSettingsSchema = new mongoose.Schema(
  {
    clinicName: {
      type: String,
      required: true,
      trim: true,
      default: 'Arogya Care Clinic',
    },
    doctorName: {
      type: String,
      required: true,
      trim: true,
      default: 'Dr. Rajesh Sharma',
    },
    specialization: {
      type: String,
      required: true,
      trim: true,
      default: 'Consultant General Physician & Diabetologist',
    },
    qualification: {
      type: String,
      required: true,
      trim: true,
      default: 'MBBS, MD (Internal Medicine)',
    },
    address: {
      type: String,
      required: true,
      trim: true,
      default: '204, Health Plaza, MG Road, Pune, Maharashtra 411001',
    },
    contactNumber: {
      type: String,
      required: true,
      trim: true,
      default: '+91 98765 43210',
    },
    openingTime: {
      type: String,
      required: true,
      default: '09:00',
    },
    closingTime: {
      type: String,
      required: true,
      default: '20:00',
    },
    workingDays: {
      type: [String],
      default: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    },
    dailyTokenLimit: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
      default: 60,
    },
    averageConsultationTime: {
      type: Number,
      required: true,
      min: 1,
      max: 120,
      default: 10,
    },
    bookingEnabled: {
      type: Boolean,
      default: true,
    },
    futureBookingEnabled: {
      type: Boolean,
      default: true,
    },
    whatsappEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ClinicSettings', clinicSettingsSchema);
