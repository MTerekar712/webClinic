const DailyTokenCounter = require('../models/DailyTokenCounter');
const { getSessionCapacity, SESSIONS } = require('../utils/sessionUtils');

/**
 * Generates the next unique token number for a given appointmentDate (YYYY-MM-DD)
 * and session ('morning' | 'evening') in a concurrency-safe manner.
 * Cancelled token numbers are never decremented or reused.
 */
const allocateNextToken = async (appointmentDate, session, sessionCapacity) => {
  try {
    await DailyTokenCounter.findOneAndUpdate(
      { appointmentDate, session },
      { $setOnInsert: { appointmentDate, session, lastTokenNumber: 0 } },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err.code !== 11000) {
      throw err;
    }
  }

  const counter = await DailyTokenCounter.findOneAndUpdate(
    {
      appointmentDate,
      session,
      lastTokenNumber: { $lt: sessionCapacity },
    },
    { $inc: { lastTokenNumber: 1 } },
    { new: true }
  );

  if (!counter) {
    const label = SESSIONS[session]?.label || session;
    const error = new Error(
      `${label} capacity (${sessionCapacity} tokens) is full for ${appointmentDate}. Please select another session or date.`
    );
    error.statusCode = 409;
    error.code = 'SESSION_CAPACITY_REACHED';
    throw error;
  }

  return counter.lastTokenNumber;
};

/**
 * Returns live capacity & remaining available tokens for a date + session.
 */
const getSessionAvailability = async (appointmentDate, session, settings) => {
  const capacity =
    typeof settings === 'number'
      ? getSessionCapacity(session, { averageConsultationTime: settings })
      : getSessionCapacity(session, settings);
  const counter = await DailyTokenCounter.findOne({ appointmentDate, session }).lean();
  const issuedCount = counter?.lastTokenNumber || 0;
  const availableTokens = Math.max(0, capacity - issuedCount);
  const cfg = SESSIONS[session];

  return {
    session,
    label: cfg.label,
    displayTiming: cfg.displayTiming,
    capacity,
    issuedCount,
    availableTokens,
  };
};

module.exports = {
  allocateNextToken,
  getSessionAvailability,
};
