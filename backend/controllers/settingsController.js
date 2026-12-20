const { validationResult } = require('express-validator');
const { getClinicSettings } = require('../services/settingsService');
const { evaluateAndNotifyQueuePatients } = require('../services/notificationService');
const { emitSettingsUpdate, emitQueueUpdate } = require('../sockets/queueSocket');
const { getTodayIST } = require('../utils/dateUtils');
const { getSessionCapacity } = require('../utils/sessionUtils');

const formatSettingsWithCapacities = (settingsDoc) => {
  const obj = settingsDoc.toObject ? settingsDoc.toObject() : { ...settingsDoc };
  const morningCapacity = getSessionCapacity('morning', obj);
  const eveningCapacity = getSessionCapacity('evening', obj);
  return {
    ...obj,
    morningTokenLimit: morningCapacity,
    eveningTokenLimit: eveningCapacity,
    morningCapacity,
    eveningCapacity,
  };
};

exports.getPublicSettings = async (req, res, next) => {
  try {
    const settings = await getClinicSettings();
    return res.json({
      success: true,
      data: formatSettingsWithCapacities(settings),
    });
  } catch (err) {
    next(err);
  }
};

exports.updateSettings = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0].msg,
        errors: errors.array(),
      });
    }

    const settings = await getClinicSettings();
    const allowedFields = [
      'clinicName',
      'doctorName',
      'specialization',
      'qualification',
      'address',
      'contactNumber',
      'googleMapsUrl',
      'morningStartTime',
      'morningEndTime',
      'eveningStartTime',
      'eveningEndTime',
      'openingTime',
      'closingTime',
      'workingDays',
      'dailyTokenLimit',
      'morningTokenLimit',
      'eveningTokenLimit',
      'averageConsultationTime',
      'bookingEnabled',
      'futureBookingEnabled',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        settings[field] = req.body[field];
      }
    }

    // Keep dailyTokenLimit synced to total configured session capacities
    settings.dailyTokenLimit =
      getSessionCapacity('morning', settings) + getSessionCapacity('evening', settings);

    await settings.save();
    const formatted = formatSettingsWithCapacities(settings);
    emitSettingsUpdate(formatted);

    const today = getTodayIST();
    await Promise.all([
      evaluateAndNotifyQueuePatients(today, 'morning'),
      evaluateAndNotifyQueuePatients(today, 'evening'),
    ]);
    await Promise.all([emitQueueUpdate(today, 'morning'), emitQueueUpdate(today, 'evening')]);

    return res.json({
      success: true,
      message: 'Clinic settings updated successfully.',
      data: formatted,
    });
  } catch (err) {
    next(err);
  }
};
