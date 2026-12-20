const Admin = require('../models/Admin');
const { getClinicSettings } = require('../services/settingsService');
const { migrateLegacyData } = require('./migrateLegacyData');

const ensureDefaultAdminAndSettings = async () => {
  await migrateLegacyData();
  await getClinicSettings();

  const existingCount = await Admin.countDocuments();
  if (existingCount === 0) {
    const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
    const email = (process.env.ADMIN_EMAIL || 'admin@clinic.com').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'Admin@123';

    await Admin.create({ username, email, password });
    console.log(`Default admin seeded (${email})`);
  }
};

if (require.main === module) {
  require('dotenv').config();
  const connectDB = require('../config/db');
  connectDB()
    .then(() => ensureDefaultAdminAndSettings())
    .then(() => {
      console.log('Seed completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { ensureDefaultAdminAndSettings };
