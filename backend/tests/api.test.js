const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const { Server } = require('socket.io');
const { io: Client } = require('socket.io-client');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_unit_tests';
process.env.ADMIN_USERNAME = 'testadmin';
process.env.ADMIN_EMAIL = 'testadmin@clinic.com';
process.env.ADMIN_PASSWORD = 'TestPassword123!';

const createApp = require('../app');
const { initSocket } = require('../sockets/queueSocket');
const { ensureDefaultAdminAndSettings } = require('../utils/seedAdmin');
const { getTodayIST, getOffsetDateIST, getWeekdayIST } = require('../utils/dateUtils');

let mongod;
let server;
let app;
let baseUrl;
let adminToken;

const getNextWorkingFutureDate = (workingDays) => {
  for (let offset = 1; offset <= 14; offset++) {
    const dateStr = getOffsetDateIST(offset);
    if (workingDays.includes(getWeekdayIST(dateStr))) {
      return dateStr;
    }
  }
  return getOffsetDateIST(1);
};

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await ensureDefaultAdminAndSettings();

  app = createApp();
  server = http.createServer(app);
  const io = new Server(server, { cors: { origin: '*' } });
  initSocket(io);

  await new Promise((resolve) => {
    server.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

test('1. Health check & public settings', async () => {
  const healthRes = await request(app).get('/api/health');
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.body.status, 'ok');

  const settingsRes = await request(app).get('/api/settings');
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.body.success, true);
  assert.ok(settingsRes.body.data.clinicName);
});

test('2. Admin login & protected route enforcement', async () => {
  const unauthRes = await request(app).get('/api/admin/dashboard');
  assert.equal(unauthRes.status, 401);

  const loginRes = await request(app).post('/api/admin/login').send({
    identifier: 'testadmin',
    password: 'TestPassword123!',
  });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.body.token);
  adminToken = loginRes.body.token;

  const profileRes = await request(app)
    .get('/api/admin/profile')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(profileRes.status, 200);
  assert.equal(profileRes.body.admin.username, 'testadmin');
});

test('3. Ensure all 7 days working for test predictability & book today + future + concurrency', async () => {
  const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const updateRes = await request(app)
    .put('/api/admin/settings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ workingDays: allDays, dailyTokenLimit: 50, averageConsultationTime: 10 });
  assert.equal(updateRes.status, 200);

  const today = getTodayIST();
  const futureDate = getNextWorkingFutureDate(allDays);
  const pastDate = getOffsetDateIST(-1);

  // Reject past date
  const pastRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Past Patient',
    mobile: '9876543210',
    appointmentDate: pastDate,
  });
  assert.equal(pastRes.status, 400);

  // Simultaneous concurrent bookings for today (10 different patients at once)
  const concurrentPromises = Array.from({ length: 10 }, (_, idx) =>
    request(app)
      .post('/api/appointments/book')
      .send({
        patientName: `Patient ${idx + 1}`,
        mobile: `987654320${idx}`,
        appointmentDate: today,
      })
  );

  const results = await Promise.all(concurrentPromises);
  for (const r of results) {
    assert.equal(r.status, 201);
    assert.ok(r.body.data.bookingReference);
    assert.equal(r.body.data.whatsappStatus, undefined);
  }

  const tokenNumbers = results.map((r) => r.body.data.tokenNumber).sort((a, b) => a - b);
  assert.deepEqual(tokenNumbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  // Duplicate active booking for same mobile & date must be rejected
  const dupRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Patient 1 Again',
    mobile: '9876543200',
    appointmentDate: today,
  });
  assert.equal(dupRes.status, 409);

  // Future appointment booking resets token to 001 for that date
  const futureRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Future Patient',
    mobile: '9876543299',
    appointmentDate: futureDate,
  });
  assert.equal(futureRes.status, 201);
  assert.equal(futureRes.body.data.tokenNumber, 1);
  assert.equal(futureRes.body.data.formattedToken, '001');
});

test('4. Cancelled token is never reused & single In Progress constraint + Socket.IO broadcast', async () => {
  const today = getTodayIST();

  // Connect Socket.IO client
  const socket = Client(baseUrl, { query: { date: today }, transports: ['websocket'] });
  const receivedSnapshots = [];
  await new Promise((resolve) => {
    socket.on('queue:updated', (snap) => {
      receivedSnapshots.push(snap);
      if (receivedSnapshots.length === 1) resolve();
    });
  });

  // Get today's appointments
  const listRes = await request(app)
    .get(`/api/admin/appointments?date=${today}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(listRes.status, 200);
  const apts = listRes.body.data.sort((a, b) => a.tokenNumber - b.tokenNumber);
  const token1 = apts[0];
  const token2 = apts[1];

  // Mark Token 1 In Progress
  const start1Res = await request(app)
    .patch(`/api/admin/appointments/${token1._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'In Progress' });
  assert.equal(start1Res.status, 200);

  // Trying to mark Token 2 In Progress without completing Token 1 must return 409
  const conflictRes = await request(app)
    .patch(`/api/admin/appointments/${token2._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'In Progress' });
  assert.equal(conflictRes.status, 409);

  // Cancel Token 2
  const cancel2Res = await request(app)
    .patch(`/api/admin/appointments/${token2._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'Cancelled' });
  assert.equal(cancel2Res.status, 200);

  // Book a new patient -> must receive Token 11 (never reuse cancelled Token 2)
  const nextBookRes = await request(app).post('/api/appointments/book').send({
    patientName: 'New Patient Eleven',
    mobile: '9876543288',
    appointmentDate: today,
  });
  assert.equal(nextBookRes.status, 201);
  assert.equal(nextBookRes.body.data.tokenNumber, 11);

  // Verify Socket.IO received live updates & anonymized public queue hides mobile numbers
  assert.ok(receivedSnapshots.length >= 2);
  const liveRes = await request(app).get('/api/queue/live');
  assert.equal(liveRes.status, 200);
  assert.equal(liveRes.body.data.currentlyConsulting.tokenNumber, 1);
  assert.equal(JSON.stringify(liveRes.body.data).includes('9876543200'), false);

  // Check my-position for Token 3
  const posRes = await request(app).get(`/api/queue/my-position?tokenNumber=3&date=${today}`);
  assert.equal(posRes.status, 200);
  assert.equal(posRes.body.data.position, 1); // Token 2 was cancelled, Token 1 is In Progress, so Token 3 is next!

  socket.disconnect();
});

test('5. Reports JSON & CSV export (no WhatsApp fields)', async () => {
  const reportsJson = await request(app)
    .get('/api/admin/reports?range=daily&format=json')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(reportsJson.status, 200);
  assert.ok(reportsJson.body.data.summary.totalAppointments >= 11);

  const reportsCsv = await request(app)
    .get('/api/admin/reports?range=daily&format=csv')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(reportsCsv.status, 200);
  assert.match(reportsCsv.headers['content-type'], /text\/csv/);
  assert.ok(reportsCsv.text.includes('Appointment Date,Token Number,Patient Name'));
});

test('6. Advance patient notifications (10, 5, 3, 1, called) via live queue, Socket.IO & MongoDB', async () => {
  // Use a clean future date with 13 sample appointments to test all 5 thresholds
  const testDate = getOffsetDateIST(3);
  const booked = [];

  for (let i = 1; i <= 13; i++) {
    const mobile = `98765000${String(i).padStart(2, '0')}`;
    const res = await request(app).post('/api/appointments/book').send({
      patientName: `Queue Patient ${i}`,
      mobile,
      appointmentDate: testDate,
    });
    assert.equal(res.status, 201);
    booked.push(res.body.data);
  }

  // Target patient is Token 13 (idx 12).
  // Token 2 will be cancelled so live queue has 11 active patients ahead of Token 13 initially.
  const targetApt = booked[12]; // Token 13
  const cancelledApt = booked[1]; // Token 2

  // Verify wrong mobile is rejected & valid mobile succeeds
  const badVerify = await request(app).get(
    `/api/appointments/track?bookingReference=${targetApt.bookingReference}&mobile=9999999999`
  );
  assert.equal(badVerify.status, 404);

  const goodVerify = await request(app).get(
    `/api/appointments/track?bookingReference=${targetApt.bookingReference}&mobile=${targetApt.mobile}`
  );
  assert.equal(goodVerify.status, 200);
  assert.equal(goodVerify.body.data.appointment.formattedToken, '013');

  // Connect Socket.IO client for Token 13 and Cancelled Token 2
  const socketTarget = Client(baseUrl, { query: { date: testDate }, transports: ['websocket'] });
  const socketCancelled = Client(baseUrl, { query: { date: testDate }, transports: ['websocket'] });

  const targetNotifs = [];
  const cancelledNotifs = [];

  await Promise.all([
    new Promise((resolve) => {
      socketTarget.on('patient:sync', () => resolve());
      socketTarget.on('connect', () => {
        socketTarget.emit('patient:subscribe', {
          bookingReference: targetApt.bookingReference,
          mobile: targetApt.mobile,
        });
      });
    }),
    new Promise((resolve) => {
      socketCancelled.on('patient:sync', () => resolve());
      socketCancelled.on('connect', () => {
        socketCancelled.emit('patient:subscribe', {
          bookingReference: cancelledApt.bookingReference,
          mobile: cancelledApt.mobile,
        });
      });
    }),
  ]);

  socketTarget.on('patient:notification', (n) => targetNotifs.push(n));
  socketCancelled.on('patient:notification', (n) => cancelledNotifs.push(n));

  // Step 1: Cancel Token 2 -> live queue now has 11 active patients ahead of Token 13
  await request(app)
    .patch(`/api/admin/appointments/${cancelledApt.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'Cancelled' });

  // Step 2: Start Token 1 (In Progress) -> Token 13 still has 11 active ahead (Token 1 In Progress + Tokens 3..12 Waiting = 11)
  await request(app)
    .patch(`/api/admin/appointments/${booked[0].id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'In Progress', autoCompleteCurrent: true });

  // Step 3: Advance through Tokens 3..12 one by one (auto-completing previous)
  // Token 3 In Progress -> 10 ahead of Token 13 ("Your turn is approaching! 10 patients are ahead of you.")
  // Token 8 In Progress -> 5 ahead of Token 13 ("Only 5 patients are ahead of you. Please get ready.")
  // Token 10 In Progress -> 3 ahead of Token 13 ("Only 3 patients are ahead of you.")
  // Token 12 In Progress -> 1 ahead of Token 13 ("You are next! Please be ready.")
  for (let idx = 2; idx <= 11; idx++) {
    const res = await request(app)
      .patch(`/api/admin/appointments/${booked[idx].id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'In Progress', autoCompleteCurrent: true });
    assert.equal(res.status, 200);
  }

  // Step 4: Call Token 13 ("It's your turn! Please proceed to the doctor's cabin.")
  const callTargetRes = await request(app)
    .patch(`/api/admin/appointments/${targetApt.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'In Progress', autoCompleteCurrent: true });
  assert.equal(callTargetRes.status, 200);

  await new Promise((r) => setTimeout(r, 200));

  const expectedMessages = [
    'Your turn is approaching! 10 patients are ahead of you.',
    'Only 5 patients are ahead of you. Please get ready.',
    'Only 3 patients are ahead of you.',
    'You are next! Please be ready.',
    "It's your turn! Please proceed to the doctor's cabin.",
  ];

  const receivedMessages = targetNotifs.map((n) => n.message);
  for (const msg of expectedMessages) {
    assert.ok(receivedMessages.includes(msg), `Missing notification: ${msg}`);
  }
  // Ensure no duplicates were emitted
  assert.equal(targetNotifs.length, 5);

  // Cancelled Token 2 must NEVER receive any advance or turn notifications
  assert.equal(cancelledNotifs.length, 0);

  // Verify reconnection sync restores all 5 notifications from MongoDB without loss
  socketTarget.disconnect();
  const reconnectSocket = Client(baseUrl, { query: { date: testDate }, transports: ['websocket'] });
  const syncedPayload = await new Promise((resolve) => {
    reconnectSocket.on('patient:sync', (payload) => resolve(payload));
    reconnectSocket.on('connect', () => {
      reconnectSocket.emit('patient:subscribe', {
        bookingReference: targetApt.bookingReference,
        mobile: targetApt.mobile,
      });
    });
  });

  assert.equal(syncedPayload.notifications.length, 5);
  assert.equal(syncedPayload.unreadCount, 5);

  // Mark all as read
  const markReadRes = await request(app)
    .patch('/api/appointments/track/notifications/read')
    .send({
      bookingReference: targetApt.bookingReference,
      mobile: targetApt.mobile,
    });
  assert.equal(markReadRes.status, 200);
  assert.equal(markReadRes.body.data.unreadCount, 0);

  reconnectSocket.disconnect();
  socketCancelled.disconnect();
});
