const mongoose = require('mongoose');

const clinicSettingsSchema = new mongoose.Schema(
  {
    clinicName: {
      type: String,
      required: true,
      trim: true,
      default: 'Dr. Sanjay Tayade Clinic',
    },
    doctorName: {
      type: String,
      required: true,
      trim: true,
      default: 'Dr. Sanjay Tayade',
    },
    specialization: {
      type: String,
      required: true,
      trim: true,
      default: 'General Physician & Family Medicine',
    },
    qualification: {
      type: String,
      required: true,
      trim: true,
      default: 'MBBS',
    },
    address: {
      type: String,
      required: true,
      trim: true,
      default:
        'Shop No. 01, Chitrakut Co-Operative Housing Society, Near Shiv Sena Shaka - 166, GTB Nagar, Mumbai, Maharashtra',
    },
    contactNumber: {
      type: String,
      required: true,
      trim: true,
      default: '+91 98920 52395',
    },
    googleMapsUrl: {
      type: String,
      trim: true,
      default:
        'https://www.google.com/maps/search/?api=1&query=Dr.+Sanjay+Tayade+Clinic,+Shop+No.+01,+Chitrakut+Co-Operative+Housing+Society,+Near+Shiv+Sena+Shaka+166,+GTB+Nagar,+Mumbai,+Maharashtra',
    },
    morningStartTime: {
      type: String,
      default: '11:00',
    },
    morningEndTime: {
      type: String,
      default: '14:30',
    },
    eveningStartTime: {
      type: String,
      default: '18:30',
    },
    eveningEndTime: {
      type: String,
      default: '22:30',
    },
    openingTime: {
      type: String,
      required: true,
      default: '11:00',
    },
    closingTime: {
      type: String,
      required: true,
      default: '22:30',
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
      default: 45,
    },
    morningTokenLimit: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
      default: 21,
    },
    eveningTokenLimit: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
      default: 24,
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
  },
  { timestamps: true }
);

module.exports = mongoose.model('ClinicSettings', clinicSettingsSchema);
