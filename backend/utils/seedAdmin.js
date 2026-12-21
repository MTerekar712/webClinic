const Admin = require('../models/Admin');
const { getClinicSettings } = require('../services/settingsService');
const { migrateLegacyData } = require('./migrateLegacyData');

/**
 * Seeds the default admin if none exists, or securely syncs the existing
 * admin account with ADMIN_USERNAME / ADMIN_EMAIL / ADMIN_PASSWORD env vars
 * so updated environment credentials always take effect without deleting data.
 */
const ensureDefaultAdminAndSettings = async () => {
  await migrateLegacyData();
  await getClinicSettings();

  const envUsername = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const envEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD || '';

  const existingCount = await Admin.countDocuments();
  if (existingCount === 0) {
    const username = envUsername || 'admin';
    const email = envEmail || 'admin@clinic.com';
    const password = envPassword || 'Admin@123';

    await Admin.create({ username, email, password });
    console.log('Default admin account initialized.');
    return;
  }

  // Sync existing admin account if environment variables are configured
  if (!envUsername && !envEmail && !envPassword) {
    return;
  }

  let admin = null;
  if (envEmail || envUsername) {
    const orQuery = [];
    if (envEmail) orQuery.push({ email: envEmail });
    if (envUsername) orQuery.push({ username: envUsername });
    admin = await Admin.findOne({ $or: orQuery }).select('+password');
  }
  if (!admin) {
    // Single-doctor clinic: fall back to the primary existing admin account
    admin = await Admin.findOne().sort({ createdAt: 1 }).select('+password');
  }

  if (!admin) return;

  let changed = false;
  if (envUsername && admin.username !== envUsername) {
    admin.username = envUsername;
    changed = true;
  }
  if (envEmail && admin.email !== envEmail) {
    admin.email = envEmail;
    changed = true;
  }
  if (envPassword) {
    const matchesExisting = await admin.comparePassword(envPassword);
    if (!matchesExisting) {
      admin.password = envPassword; // Hashed automatically by Admin pre('save') hook
      changed = true;
    }
  }

  if (changed) {
    await admin.save();
    console.log('Admin credentials synced from environment.');
  }
};

if (require.main === module) {
  require('dotenv').config();
  const connectDB = require('../config/db');
  connectDB()
    .then(() => ensureDefaultAdminAndSettings())
    .then(() => {
      console.log('Seed/sync completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { ensureDefaultAdminAndSettings };
