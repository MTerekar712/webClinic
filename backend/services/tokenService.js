const DailyTokenCounter = require('../models/DailyTokenCounter');

/**
 * Generates the next unique token number for a given appointmentDate (YYYY-MM-DD)
 * in a concurrency-safe manner using atomic MongoDB findOneAndUpdate operations.
 * Cancelled token numbers are never decremented or reused.
 *
 * @param {string} appointmentDate - YYYY-MM-DD in Asia/Kolkata
 * @param {number} dailyTokenLimit - Maximum allowed tokens for the day
 * @returns {Promise<number>} The allocated token number
 */
const allocateNextToken = async (appointmentDate, dailyTokenLimit) => {
  // Step 1: Atomically ensure counter document exists for this date without race errors
  try {
    await DailyTokenCounter.findOneAndUpdate(
      { appointmentDate },
      { $setOnInsert: { appointmentDate, lastTokenNumber: 0 } },
      { upsert: true, new: true }
    );
  } catch (err) {
    // Ignore duplicate key error (E11000) if two requests upsert simultaneously
    if (err.code !== 11000) {
      throw err;
    }
  }

  // Step 2: Atomically increment only if below dailyTokenLimit
  const counter = await DailyTokenCounter.findOneAndUpdate(
    {
      appointmentDate,
      lastTokenNumber: { $lt: dailyTokenLimit },
    },
    { $inc: { lastTokenNumber: 1 } },
    { new: true }
  );

  if (!counter) {
    const error = new Error(
      `Daily token limit (${dailyTokenLimit}) has been reached for ${appointmentDate}. Please select another date.`
    );
    error.statusCode = 409;
    error.code = 'DAILY_LIMIT_REACHED';
    throw error;
  }

  return counter.lastTokenNumber;
};

module.exports = {
  allocateNextToken,
};
