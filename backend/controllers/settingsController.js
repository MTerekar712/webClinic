const { validationResult } = require('express-validator');
const { getClinicSettings } = require('../services/settingsService');
const { evaluateAndNotifyQueuePatients } = require('../services/notificationService');
const { emitSettingsUpdate, emitQueueUpdate } = require('../sockets/queueSocket');
const { getTodayIST } = require('../utils/dateUtils');

exports.getPublicSettings = async (req, res, next) => {
  try {
    const settings = await getClinicSettings();
    return res.json({
      success: true,
      data: settings,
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
      'openingTime',
      'closingTime',
      'workingDays',
      'dailyTokenLimit',
      'averageConsultationTime',
      'bookingEnabled',
      'futureBookingEnabled',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        settings[field] = req.body[field];
      }
    }

    await settings.save();
    emitSettingsUpdate(settings);
    const today = getTodayIST();
    await evaluateAndNotifyQueuePatients(today);
    await emitQueueUpdate(today);

    return res.json({
      success: true,
      message: 'Clinic settings updated successfully.',
      data: settings,
    });
  } catch (err) {
    next(err);
  }
};
