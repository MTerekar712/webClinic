const { getQueueSnapshot, getPatientQueuePosition } = require('../services/queueService');
const { getTodayIST, isValidDateString } = require('../utils/dateUtils');

exports.getLiveQueue = async (req, res, next) => {
  try {
    const { session } = req.query;
    const snapshot = await getQueueSnapshot(getTodayIST(), session);
    return res.json({
      success: true,
      data: snapshot,
    });
  } catch (err) {
    next(err);
  }
};

exports.getQueueByDate = async (req, res, next) => {
  try {
    const { date } = req.params;
    const { session } = req.query;
    if (!isValidDateString(date)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format. Use YYYY-MM-DD.',
      });
    }
    const snapshot = await getQueueSnapshot(date, session);
    return res.json({
      success: true,
      data: snapshot,
    });
  } catch (err) {
    next(err);
  }
};

exports.getMyQueuePosition = async (req, res, next) => {
  try {
    const { mobile, tokenNumber, date, session } = req.query;
    const targetDate = date ? date.trim() : getTodayIST();

    if (!isValidDateString(targetDate)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format. Use YYYY-MM-DD.',
      });
    }

    if (!mobile && !tokenNumber) {
      return res.status(400).json({
        success: false,
        message: 'Please provide either mobile number or token number.',
      });
    }

    if (mobile && !/^[6-9]\d{9}$/.test(mobile.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit Indian mobile number.',
      });
    }

    const cleanedToken = tokenNumber ? String(tokenNumber).trim().toUpperCase() : '';
    if (cleanedToken && !/^[ME]?\d+$/.test(cleanedToken)) {
      return res.status(400).json({
        success: false,
        message: 'Token number must be a positive number (e.g. 1, M001, E001).',
      });
    }

    const result = await getPatientQueuePosition({
      date: targetDate,
      session,
      mobile: mobile ? mobile.trim() : undefined,
      tokenNumber: cleanedToken || undefined,
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'No matching token found for the selected date and session.',
      });
    }

    return res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
