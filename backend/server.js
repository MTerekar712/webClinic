require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const createApp = require('./app');
const { initSocket } = require('./sockets/queueSocket');
const { ensureDefaultAdminAndSettings } = require('./utils/seedAdmin');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();
    await ensureDefaultAdminAndSettings();

    const app = createApp();
    const server = http.createServer(app);

    const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean);

    if (!allowedOrigins.includes('https://web-clinic-ashy.vercel.app')) {
      allowedOrigins.push('https://web-clinic-ashy.vercel.app');
    }

    const io = new Server(server, {
      cors: {
        origin: (origin, callback) => {
          const cleanOrigin = origin ? origin.trim().replace(/\/+$/, '') : '';
          if (
            !cleanOrigin ||
            allowedOrigins.includes('*') ||
            allowedOrigins.includes(cleanOrigin) ||
            /^https:\/\/[a-zA-Z0-9-]+\.vercel\.app$/.test(cleanOrigin)
          ) {
            return callback(null, true);
          }
          return callback(new Error('Not allowed by CORS'));
        },
        methods: ['GET', 'POST', 'PATCH', 'PUT'],
        credentials: true,
      },
    });

    initSocket(io);

    server.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
};

startServer();
