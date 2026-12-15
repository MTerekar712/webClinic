const { getQueueSnapshot, getPatientQueuePosition } = require('../services/queueService');
const { getTodayIST, isValidDateString } = require('../utils/dateUtils');

exports.getLiveQueue = async (req, res, next) => {
  try {
    const snapshot = await getQueueSnapshot(getTodayIST());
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
    if (!isValidDateString(date)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date format. Use YYYY-MM-DD.',
      });
    }
    const snapshot = await getQueueSnapshot(date);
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
    const { mobile, tokenNumber, date } = req.query;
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

    if (tokenNumber && (!/^\d+$/.test(String(tokenNumber).trim()) || Number(tokenNumber) < 1)) {
      return res.status(400).json({
        success: false,
        message: 'Token number must be a positive integer.',
      });
    }

    const result = await getPatientQueuePosition({
      date: targetDate,
      mobile: mobile ? mobile.trim() : undefined,
      tokenNumber: tokenNumber ? Number(String(tokenNumber).trim()) : undefined,
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'No matching token found for the selected date.',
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
