const ClinicSettings = require('../models/ClinicSettings');

/**
 * Retrieves the single ClinicSettings document, creating it with defaults if missing.
 */
const getClinicSettings = async () => {
  let settings = await ClinicSettings.findOne();
  if (!settings) {
    settings = await ClinicSettings.create({});
  }
  return settings;
};

module.exports = {
  getClinicSettings,
};
