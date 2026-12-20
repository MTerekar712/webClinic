const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { apiLimiter } = require('./middleware/rateLimitMiddleware');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const appointmentRoutes = require('./routes/appointmentRoutes');
const queueRoutes = require('./routes/queueRoutes');
const adminRoutes = require('./routes/adminRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  const normalizeOrigin = (url) => (url ? url.trim().replace(/\/+$/, '') : '');

  const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  // Ensure deployed Vercel origins (including custom/preview *.vercel.app domains) are allowed
  const isAllowedOrigin = (cleanOrigin) => {
    if (!cleanOrigin) return true;
    if (allowedOrigins.includes('*') || allowedOrigins.includes(cleanOrigin)) return true;
    if (/^https:\/\/[a-zA-Z0-9-]+\.vercel\.app$/.test(cleanOrigin)) return true;
    return false;
  };

  app.use(
    cors({
      origin: (origin, callback) => {
        const cleanOrigin = normalizeOrigin(origin);
        if (isAllowedOrigin(cleanOrigin)) {
          return callback(null, true);
        }
        const corsErr = new Error('Not allowed by CORS');
        corsErr.statusCode = 403;
        return callback(corsErr);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiLimiter);

  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/queue', queueRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
};

module.exports = createApp;
