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

const getNextWorkingFutureDate = (workingDays, minOffset = 1) => {
  for (let offset = minOffset; offset <= 21; offset++) {
    const dateStr = getOffsetDateIST(offset);
    if (workingDays.includes(getWeekdayIST(dateStr))) {
      return dateStr;
    }
  }
  return getOffsetDateIST(minOffset);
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
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

test('1. Health check & Dr. Sanjay Tayade Clinic settings with auto capacity', async () => {
  const healthRes = await request(app).get('/api/health');
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.body.status, 'ok');

  const settingsRes = await request(app).get('/api/settings');
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.body.data.doctorName, 'Dr. Sanjay Tayade');
  assert.equal(settingsRes.body.data.morningCapacity, 21); // floor(210 / 10)
  assert.equal(settingsRes.body.data.eveningCapacity, 24); // floor(240 / 10)
});

test('2. Admin login (username & email) & protected route enforcement', async () => {
  const unauthRes = await request(app).get('/api/admin/dashboard');
  assert.equal(unauthRes.status, 401);

  // Login using username
  const loginRes = await request(app).post('/api/admin/login').send({
    identifier: 'testadmin',
    password: 'TestPassword123!',
  });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.body.token);
  adminToken = loginRes.body.token;

  // Login using email
  const emailLoginRes = await request(app).post('/api/admin/login').send({
    identifier: 'testadmin@clinic.com',
    password: 'TestPassword123!',
  });
  assert.equal(emailLoginRes.status, 200);
  assert.ok(emailLoginRes.body.token);
});

test('3. Morning & Evening concurrent bookings, future date reset, and duplicate protection', async () => {
  const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const updateRes = await request(app)
    .put('/api/admin/settings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ workingDays: allDays, averageConsultationTime: 10 });
  assert.equal(updateRes.status, 200);

  const futureDate1 = getNextWorkingFutureDate(allDays, 1);
  const futureDate2 = getNextWorkingFutureDate(allDays, 2);
  const pastDate = getOffsetDateIST(-1);

  // Reject past date
  const pastRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Past Patient',
    mobile: '9876543210',
    appointmentDate: pastDate,
    session: 'morning',
  });
  assert.equal(pastRes.status, 400);

  // Reject invalid session
  const badSessionRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Bad Session',
    mobile: '9876543210',
    appointmentDate: futureDate1,
    session: 'afternoon',
  });
  assert.equal(badSessionRes.status, 400);

  // 10 simultaneous Morning bookings on futureDate1 -> M001..M010
  const morningPromises = Array.from({ length: 10 }, (_, idx) =>
    request(app)
      .post('/api/appointments/book')
      .send({
        patientName: `Morning Patient ${idx + 1}`,
        mobile: `987654320${idx}`,
        appointmentDate: futureDate1,
        session: 'morning',
      })
  );

  const morningResults = await Promise.all(morningPromises);
  for (const r of morningResults) {
    assert.equal(r.status, 201);
    assert.equal(r.body.data.session, 'morning');
    assert.ok(r.body.data.formattedToken.startsWith('M'));
  }

  const morningTokens = morningResults.map((r) => r.body.data.tokenNumber).sort((a, b) => a - b);
  assert.deepEqual(morningTokens, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  // Same mobile CAN book Evening session on the same date -> E001
  const eveningBook = await request(app).post('/api/appointments/book').send({
    patientName: 'Morning Patient 1',
    mobile: '9876543200',
    appointmentDate: futureDate1,
    session: 'evening',
  });
  assert.equal(eveningBook.status, 201);
  assert.equal(eveningBook.body.data.formattedToken, 'E001');

  // Duplicate active booking in same session & date must be rejected
  const dupRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Morning Patient 1 Again',
    mobile: '9876543200',
    appointmentDate: futureDate1,
    session: 'morning',
  });
  assert.equal(dupRes.status, 409);

  // Next date resets Morning to M001
  const nextDateRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Next Day Patient',
    mobile: '9876543299',
    appointmentDate: futureDate2,
    session: 'morning',
  });
  assert.equal(nextDateRes.status, 201);
  assert.equal(nextDateRes.body.data.formattedToken, 'M001');
});

test('4. Custom Morning & Evening token limits & preserving existing bookings', async () => {
  const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const capDate = getNextWorkingFutureDate(allDays, 1);

  // Customize Morning token limit to 2 and Evening token limit to 30
  const settingsUpdate = await request(app)
    .put('/api/admin/settings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ morningTokenLimit: 2, eveningTokenLimit: 30 });
  assert.equal(settingsUpdate.status, 200);
  assert.equal(settingsUpdate.body.data.morningCapacity, 2);
  assert.equal(settingsUpdate.body.data.eveningCapacity, 30);

  // Existing 10 Morning bookings on capDate are still preserved in admin list!
  const listRes = await request(app)
    .get(`/api/admin/appointments?date=${capDate}&session=morning`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.data.length, 10);

  // New Morning booking beyond custom limit (10 >= 2) must be rejected with 409
  const overCapRes = await request(app).post('/api/appointments/book').send({
    patientName: 'Over Capacity',
    mobile: '9876543277',
    appointmentDate: capDate,
    session: 'morning',
  });
  assert.equal(overCapRes.status, 409);

  // Restore Morning & Evening token limits
  await request(app)
    .put('/api/admin/settings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ morningTokenLimit: 21, eveningTokenLimit: 24, averageConsultationTime: 10 });
});

test('5. Independent Morning/Evening admin queues, cancellation & live queue isolation', async () => {
  const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const targetDate = getNextWorkingFutureDate(allDays, 1);

  // Morning and Evening appointments never mix
  const [mList, eList] = await Promise.all([
    request(app)
      .get(`/api/admin/appointments?date=${targetDate}&session=morning`)
      .set('Authorization', `Bearer ${adminToken}`),
    request(app)
      .get(`/api/admin/appointments?date=${targetDate}&session=evening`)
      .set('Authorization', `Bearer ${adminToken}`),
  ]);
  assert.equal(mList.body.data.every((a) => a.session === 'morning'), true);
  assert.equal(eList.body.data.every((a) => a.session === 'evening'), true);

  const morningApts = mList.body.data.sort((a, b) => a.tokenNumber - b.tokenNumber);
  const eveningApts = eList.body.data.sort((a, b) => a.tokenNumber - b.tokenNumber);

  // Start Morning M001 and Evening E001 In Progress simultaneously (allowed because different sessions!)
  const startM1 = await request(app)
    .patch(`/api/admin/appointments/${morningApts[0]._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'In Progress' });
  assert.equal(startM1.status, 200);

  const startE1 = await request(app)
    .patch(`/api/admin/appointments/${eveningApts[0]._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'In Progress' });
  assert.equal(startE1.status, 200);

  // Starting M002 while M001 is In Progress without autoCompleteCurrent must return 409
  const conflictM2 = await request(app)
    .patch(`/api/admin/appointments/${morningApts[1]._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'In Progress' });
  assert.equal(conflictM2.status, 409);

  // Cancel M002 and verify next booking gets M011 (never reuses M002)
  await request(app)
    .patch(`/api/admin/appointments/${morningApts[1]._id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'Cancelled' });

  const m11Res = await request(app).post('/api/appointments/book').send({
    patientName: 'Morning Eleven',
    mobile: '9876543288',
    appointmentDate: targetDate,
    session: 'morning',
  });
  assert.equal(m11Res.status, 201);
  assert.equal(m11Res.body.data.formattedToken, 'M011');

  // Public queue hides mobile numbers
  const pubQueue = await request(app).get(`/api/queue/${targetDate}?session=morning`);
  assert.equal(pubQueue.status, 200);
  assert.equal(pubQueue.body.data.currentlyConsulting.formattedToken, 'M001');
  assert.equal(JSON.stringify(pubQueue.body.data).includes('9876543200'), false);

  // Reports CSV includes Session column
  const reportsCsv = await request(app)
    .get(`/api/admin/reports?range=custom&startDate=${targetDate}&endDate=${targetDate}&format=csv`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(reportsCsv.status, 200);
  assert.ok(reportsCsv.text.includes('Appointment Date,Session,Token Number,Patient Name'));
});

test('6. Advance notifications (20, 15, 10, 5, called) in Evening queue via Socket.IO & MongoDB', async () => {
  const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const testDate = getNextWorkingFutureDate(allDays, 5);
  const booked = [];

  // Book 23 patients in Evening session (capacity = 24)
  for (let i = 1; i <= 23; i++) {
    const mobile = `98765100${String(i).padStart(2, '0')}`;
    const res = await request(app).post('/api/appointments/book').send({
      patientName: `Evening Patient ${i}`,
      mobile,
      appointmentDate: testDate,
      session: 'evening',
    });
    assert.equal(res.status, 201);
    booked.push(res.body.data);
  }

  const targetApt = booked[22]; // E023
  const cancelledApt = booked[1]; // E002

  const socketTarget = Client(baseUrl, {
    query: { date: testDate, session: 'evening' },
    transports: ['websocket'],
    reconnection: false,
  });
  const socketCancelled = Client(baseUrl, {
    query: { date: testDate, session: 'evening' },
    transports: ['websocket'],
    reconnection: false,
  });
  let reconnectSocket = null;

  try {
    const targetNotifs = [];
    const cancelledNotifs = [];

    const subscribeAndWait = (sock, ref, mob) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timeout waiting for patient:sync (${ref})`)), 5000);
        sock.once('patient:sync', (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
        if (sock.connected) {
          sock.emit('patient:subscribe', { bookingReference: ref, mobile: mob });
        } else {
          sock.once('connect', () => {
            sock.emit('patient:subscribe', { bookingReference: ref, mobile: mob });
          });
        }
      });

    await Promise.all([
      subscribeAndWait(socketTarget, targetApt.bookingReference, targetApt.mobile),
      subscribeAndWait(socketCancelled, cancelledApt.bookingReference, cancelledApt.mobile),
    ]);

    socketTarget.on('patient:notification', (n) => targetNotifs.push(n));
    socketCancelled.on('patient:notification', (n) => cancelledNotifs.push(n));

    // Cancel E002 -> live queue now has 21 active patients ahead of E023
    await request(app)
      .patch(`/api/admin/appointments/${cancelledApt.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Cancelled' });

    // Call E001, then E003..E022 (auto-completing previous)
    await request(app)
      .patch(`/api/admin/appointments/${booked[0].id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'In Progress', autoCompleteCurrent: true });

    for (let idx = 2; idx <= 21; idx++) {
      const res = await request(app)
        .patch(`/api/admin/appointments/${booked[idx].id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'In Progress', autoCompleteCurrent: true });
      assert.equal(res.status, 200);
    }

    // Call E023
    const callTargetRes = await request(app)
      .patch(`/api/admin/appointments/${targetApt.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'In Progress', autoCompleteCurrent: true });
    assert.equal(callTargetRes.status, 200);

    await new Promise((r) => setTimeout(r, 250));

    const expectedMessages = [
      'Your turn is approaching! 20 patients are ahead of you.',
      'Only 15 patients are ahead of you. Please plan to arrive soon.',
      'Only 10 patients are ahead of you. Please get ready.',
      'Only 5 patients are ahead of you! Please be ready near the clinic.',
      "It's your turn! Please proceed to the doctor's cabin.",
    ];

    const receivedMessages = targetNotifs.map((n) => n.message);
    for (const msg of expectedMessages) {
      assert.ok(receivedMessages.includes(msg), `Missing notification: ${msg}`);
    }
    assert.equal(targetNotifs.length, 5);
    assert.equal(cancelledNotifs.length, 0);

    // Reconnection restores all 5 notifications from MongoDB
    socketTarget.disconnect();
    reconnectSocket = Client(baseUrl, {
      query: { date: testDate, session: 'evening' },
      transports: ['websocket'],
      reconnection: false,
    });
    const syncedPayload = await subscribeAndWait(
      reconnectSocket,
      targetApt.bookingReference,
      targetApt.mobile
    );

    assert.equal(syncedPayload.notifications.length, 5);
    assert.equal(syncedPayload.unreadCount, 5);
  } finally {
    socketTarget.disconnect();
    socketCancelled.disconnect();
    if (reconnectSocket) reconnectSocket.disconnect();
  }
});

test('7. Manual patient token assignment shares sequence, respects capacity & updates live queue', async () => {
  const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const manualDate = getNextWorkingFutureDate(allDays, 7);

  // Unauthenticated request must fail with 401
  const unauthManual = await request(app).post('/api/admin/appointments/manual').send({
    patientName: 'Unauthorized Walkin',
    mobile: '9876520001',
    appointmentDate: manualDate,
    session: 'morning',
  });
  assert.equal(unauthManual.status, 401);

  // Online bookings M001 and M002
  const online1 = await request(app).post('/api/appointments/book').send({
    patientName: 'Online One',
    mobile: '9876520001',
    appointmentDate: manualDate,
    session: 'morning',
  });
  const online2 = await request(app).post('/api/appointments/book').send({
    patientName: 'Online Two',
    mobile: '9876520002',
    appointmentDate: manualDate,
    session: 'morning',
  });
  assert.equal(online1.body.data.formattedToken, 'M001');
  assert.equal(online2.body.data.formattedToken, 'M002');

  // Manual booking without bookingSource gets M003
  const manual3 = await request(app)
    .post('/api/admin/appointments/manual')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      patientName: 'Manual Three',
      mobile: '9876520003',
      appointmentDate: manualDate,
      session: 'morning',
    });
  assert.equal(manual3.status, 201);
  assert.equal(manual3.body.data.formattedToken, 'M003');

  // Simultaneous online + manual bookings -> M004 and M005 without duplicates
  const [simOnline, simManual] = await Promise.all([
    request(app).post('/api/appointments/book').send({
      patientName: 'Sim Online',
      mobile: '9876520004',
      appointmentDate: manualDate,
      session: 'morning',
    }),
    request(app)
      .post('/api/admin/appointments/manual')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        patientName: 'Sim Manual',
        mobile: '9876520005',
        appointmentDate: manualDate,
        session: 'morning',
      }),
  ]);
  assert.equal(simOnline.status, 201);
  assert.equal(simManual.status, 201);
  const simTokens = [simOnline.body.data.tokenNumber, simManual.body.data.tokenNumber].sort(
    (a, b) => a - b
  );
  assert.deepEqual(simTokens, [4, 5]);

  // Edit manual patient details
  const editRes = await request(app)
    .patch(`/api/admin/appointments/${manual3.body.data.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ patientName: 'Walkin Three Updated', mobile: '9876520099' });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.data.patientName, 'Walkin Three Updated');

  // Cancel M003 and verify next manual booking gets M006 (never reuses M003)
  await request(app)
    .patch(`/api/admin/appointments/${manual3.body.data.id}/status`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'Cancelled' });

  const manual6 = await request(app)
    .post('/api/admin/appointments/manual')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      patientName: 'Manual Six',
      mobile: '9876520006',
      appointmentDate: manualDate,
      session: 'morning',
    });
  assert.equal(manual6.status, 201);
  assert.equal(manual6.body.data.formattedToken, 'M006');

  // Capacity check: set morningTokenLimit to 6 -> next manual booking must be rejected with 409
  await request(app)
    .put('/api/admin/settings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ morningTokenLimit: 6 });

  const overCapManual = await request(app)
    .post('/api/admin/appointments/manual')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      patientName: 'Over Capacity Manual',
      mobile: '9876520007',
      appointmentDate: manualDate,
      session: 'morning',
    });
  assert.equal(overCapManual.status, 409);

  // Live queue shows M001, M002, M004, M005, M006 in order and hides mobile numbers
  const queueRes = await request(app).get(`/api/queue/${manualDate}?session=morning`);
  assert.equal(queueRes.status, 200);
  assert.deepEqual(
    queueRes.body.data.waitingTokens.map((t) => t.formattedToken),
    ['M001', 'M002', 'M004', 'M005', 'M006']
  );
  assert.equal(JSON.stringify(queueRes.body.data).includes('9876520001'), false);

  // Restore default limit
  await request(app)
    .put('/api/admin/settings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ morningTokenLimit: 21 });
});

test('8. Existing admin env sync & secure password change with bcrypt', async () => {
  const Admin = require('../models/Admin');
  const Appointment = require('../models/Appointment');
  const beforeAppointments = await Appointment.countDocuments();

  // Simulate updating env vars on Render/server restart
  process.env.ADMIN_USERNAME = 'drtayade';
  process.env.ADMIN_EMAIL = 'drtayade@clinic.com';
  process.env.ADMIN_PASSWORD = 'NewEnvPassword456!';

  await ensureDefaultAdminAndSettings();

  // Must not create duplicate admin or delete any appointments
  const adminCount = await Admin.countDocuments();
  assert.equal(adminCount, 1);
  const afterAppointments = await Appointment.countDocuments();
  assert.equal(afterAppointments, beforeAppointments);

  // Verify password in MongoDB is bcrypt-hashed (never plain-text)
  const dbAdmin = await Admin.findOne().select('+password');
  assert.notEqual(dbAdmin.password, 'NewEnvPassword456!');
  assert.ok(dbAdmin.password.startsWith('$2'));

  // Login works with both new username and new email
  const userLogin = await request(app).post('/api/admin/login').send({
    identifier: 'drtayade',
    password: 'NewEnvPassword456!',
  });
  assert.equal(userLogin.status, 200);

  const emailLogin = await request(app).post('/api/admin/login').send({
    identifier: 'drtayade@clinic.com',
    password: 'NewEnvPassword456!',
  });
  assert.equal(emailLogin.status, 200);
  const newToken = emailLogin.body.token;

  // Reject wrong current password
  const badChange = await request(app)
    .put('/api/admin/change-password')
    .set('Authorization', `Bearer ${newToken}`)
    .send({ currentPassword: 'WrongPassword', newPassword: 'UpdatedPassword789!' });
  assert.equal(badChange.status, 401);

  // Change password securely
  const goodChange = await request(app)
    .put('/api/admin/change-password')
    .set('Authorization', `Bearer ${newToken}`)
    .send({ currentPassword: 'NewEnvPassword456!', newPassword: 'UpdatedPassword789!' });
  assert.equal(goodChange.status, 200);

  // Login with new password succeeds
  const finalLogin = await request(app).post('/api/admin/login').send({
    identifier: 'drtayade',
    password: 'UpdatedPassword789!',
  });
  assert.equal(finalLogin.status, 200);
});
