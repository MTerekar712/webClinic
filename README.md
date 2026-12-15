# Single Doctor Clinic Token Booking System

A full-stack MERN (MongoDB Atlas, Express.js, React + Vite, Node.js) application for a **single clinic and single doctor** to manage online appointment tokens, real-time in-website turn notifications, and live patient queues via Socket.IO.

---

## Key Features

- **Patient Token Booking (No Login Required)**
  - Book tokens for today or future working days (`Asia/Kolkata` timezone).
  - Concurrency-safe atomic daily token generation (`001, 002, 003...`) that resets per appointment date and never reuses cancelled token numbers.
  - Duplicate active booking prevention per mobile number and date.
  - Generates a unique `bookingReference` and secure patient tracking link (`/track/:bookingReference`).
- **Real-Time Patient Turn Notifications (Socket.IO + Browser Notifications API)**
  - Patients verify with their booking reference and 10-digit mobile number on `/track`.
  - Automatic in-website notifications and optional Browser Notifications when the tracking page is open:
    - 10 patients remaining: `"Your turn is approaching! 10 patients are ahead of you."`
    - 5 patients remaining: `"Only 5 patients are ahead of you. Please get ready."`
    - 3 patients remaining: `"Only 3 patients are ahead of you."`
    - 1 patient remaining: `"You are next! Please be ready."`
    - Doctor calls token: `"It's your turn! Please proceed to the doctor's cabin."`
  - Notification history persisted in MongoDB with unread counts and duplicate prevention.
  - Modular `notificationService.js` channel adapter architecture so external channels can be added in the future if needed.
- **Real-Time Live Patient Queue**
  - Powered by Socket.IO with automatic reconnection and 10-second fallback polling.
  - Displays Currently Consulting token (anonymized first name only), Next Token, Waiting Count, and Completed Tokens.
- **Secure Doctor / Admin Dashboard**
  - JWT + bcrypt authentication (no public admin registration).
  - Enforces a single `In Progress` appointment at a time.
  - One-click **Call Next Patient**, **Move to Next Patient**, **Mark as Completed**, and **Cancel Appointment**.
  - Daily Clinic Settings management (clinic info, timings, working days, daily token limit, consultation time, booking/future toggles).
  - Daily, Weekly, Monthly, and Custom date-range reports with CSV export.

---

## Project Structure

```text
tokenWebsite/
├── backend/
│   ├── config/db.js
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── sockets/
│   ├── tests/
│   ├── utils/
│   ├── app.js
│   ├── server.js
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── admin/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── .env.example
└── README.md
```

---

## Local Development Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your MongoDB Atlas MONGO_URI, JWT_SECRET, and optional WhatsApp credentials
npm install
npm run seed   # Seeds initial admin & clinic settings if none exist
npm run dev
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` for the patient website and `http://localhost:5173/admin/login` for the doctor portal.

### 3. Run Automated Tests

The backend includes an automated integration test suite using `mongodb-memory-server`, `supertest`, and `socket.io-client`:

```bash
cd backend
npm test
```

---

## Deployment Guide

### Database (MongoDB Atlas)
1. Create a free/shared cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow network access (`0.0.0.0/0` for Render).
3. Copy the connection string into `MONGO_URI`.

### Backend (Render)
1. Create a new **Web Service** on Render pointing to the `backend` root directory.
2. Build Command: `npm install`
3. Start Command: `npm start`
4. Add environment variables from `backend/.env.example`:
   - `NODE_ENV=production`
   - `MONGO_URI`
   - `JWT_SECRET`
   - `FRONTEND_URL` (your Vercel URL, e.g. `https://your-clinic.vercel.app`)
   - `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`

### Frontend (Vercel)
1. Import the repository into Vercel and set the **Root Directory** to `frontend`.
2. Framework Preset: **Vite**.
3. Add Environment Variables:
   - `VITE_API_URL=https://your-render-backend.onrender.com/api`
   - `VITE_SOCKET_URL=https://your-render-backend.onrender.com`
4. Deploy!
