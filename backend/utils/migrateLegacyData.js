const Appointment = require('../models/Appointment');
const DailyTokenCounter = require('../models/DailyTokenCounter');
const ClinicSettings = require('../models/ClinicSettings');

/**
 * Idempotent, backward-compatible migration for dual-session (morning/evening) support.
 * Preserves all existing appointments, counters, and patient records.
 */
const migrateLegacyData = async () => {
  // 1. Backfill missing session & bookingSource on existing Appointment documents
  await Appointment.updateMany(
    { $or: [{ session: { $exists: false } }, { session: null }] },
    { $set: { session: 'morning' } }
  );
  await Appointment.updateMany(
    { $or: [{ bookingSource: { $exists: false } }, { bookingSource: null }] },
    { $set: { bookingSource: 'online' } }
  );

  // 2. Backfill missing session on existing DailyTokenCounter documents
  await DailyTokenCounter.updateMany(
    { $or: [{ session: { $exists: false } }, { session: null }] },
    { $set: { session: 'morning' } }
  );

  // 3. Drop legacy non-session unique indexes if they exist before syncing new compound indexes
  const dropIndexIfExists = async (collection, indexName) => {
    try {
      const indexes = await collection.indexes();
      if (indexes.some((idx) => idx.name === indexName)) {
        await collection.dropIndex(indexName);
      }
    } catch {
      // Collection may not exist yet on fresh DB
    }
  };

  await dropIndexIfExists(Appointment.collection, 'appointmentDate_1_tokenNumber_1');
  await dropIndexIfExists(Appointment.collection, 'appointmentDate_1_mobile_1');
  await dropIndexIfExists(DailyTokenCounter.collection, 'appointmentDate_1');

  await Appointment.syncIndexes();
  await DailyTokenCounter.syncIndexes();

  // 4. Migrate placeholder clinic settings to Dr. Sanjay Tayade Clinic if still on old defaults
  const settings = await ClinicSettings.findOne();
  if (
    settings &&
    (settings.doctorName === 'Dr. Rajesh Sharma' || settings.clinicName === 'Arogya Care Clinic')
  ) {
    settings.clinicName = 'Dr. Sanjay Tayade Clinic';
    settings.doctorName = 'Dr. Sanjay Tayade';
    settings.specialization = 'General Physician & Family Medicine';
    settings.qualification = 'MBBS';
    settings.address =
      'Shop No. 01, Chitrakut Co-Operative Housing Society, Near Shiv Sena Shaka - 166, GTB Nagar, Mumbai, Maharashtra';
    settings.contactNumber = '+91 98920 52395';
    settings.googleMapsUrl =
      'https://www.google.com/maps/search/?api=1&query=Dr.+Sanjay+Tayade+Clinic,+Shop+No.+01,+Chitrakut+Co-Operative+Housing+Society,+Near+Shiv+Sena+Shaka+166,+GTB+Nagar,+Mumbai,+Maharashtra';
    settings.morningStartTime = '11:00';
    settings.morningEndTime = '14:30';
    settings.eveningStartTime = '18:30';
    settings.eveningEndTime = '22:30';
    settings.openingTime = '11:00';
    settings.closingTime = '22:30';
    await settings.save();
  }
};

module.exports = { migrateLegacyData };
