import { useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import {
  Play,
  CheckCircle2,
  XCircle,
  SkipForward,
  Search,
  RefreshCw,
  Eye,
  AlertCircle,
  Stethoscope,
  Sun,
  Moon,
  Plus,
  Printer,
  Pencil,
  X,
} from 'lucide-react';
import { adminApi, appointmentApi } from '../services/api';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { getTodayIST, formatReadableDate, formatTimeIST } from '../utils/dateUtils';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export default function AdminDashboardPage() {
  const today = getTodayIST();
  const [activeSession, setActiveSession] = useState('morning');
  const [dashboard, setDashboard] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [dateFilter, setDateFilter] = useState(today);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [selectedPatient, setSelectedPatient] = useState(null);

  // Manual Token Assignment Modal state
  const [manualOpen, setManualOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    patientName: '',
    mobile: '',
    appointmentDate: today,
    session: 'morning',
  });
  const [manualAvail, setManualAvail] = useState(null);
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState('');
  const [manualConfirmation, setManualConfirmation] = useState(null);
  const manualLockRef = useRef(false);

  // Edit Patient Modal state
  const [editPatient, setEditPatient] = useState(null);
  const [editForm, setEditForm] = useState({ patientName: '', mobile: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [dashRes, listRes] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getAppointments({
          date: dateFilter || 'all',
          session: activeSession,
          status: statusFilter,
          search: searchTerm.trim(),
        }),
      ]);
      setDashboard(dashRes.data);
      setAppointments(listRes.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load dashboard data.',
      });
    } finally {
      setLoading(false);
    }
  }, [dateFilter, activeSession, statusFilter, searchTerm]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
    });
    socket.on('admin:queue-changed', () => {
      loadData();
    });
    return () => socket.disconnect();
  }, [loadData]);

  useEffect(() => {
    if (!manualOpen || !manualForm.appointmentDate) return;
    appointmentApi
      .getAvailability(manualForm.appointmentDate)
      .then((res) => setManualAvail(res.data))
      .catch(() => {});
  }, [manualOpen, manualForm.appointmentDate]);

  const openManualModal = () => {
    setManualForm({
      patientName: '',
      mobile: '',
      appointmentDate: dateFilter || today,
      session: activeSession,
    });
    setManualError('');
    setManualConfirmation(null);
    setManualOpen(true);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (manualLockRef.current || manualSubmitting) return;
    setManualError('');

    if (manualForm.patientName.trim().length < 2) {
      setManualError('Patient full name is required (at least 2 characters).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(manualForm.mobile.trim())) {
      setManualError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!manualForm.appointmentDate || manualForm.appointmentDate < today) {
      setManualError('Please select today or a future appointment date.');
      return;
    }

    manualLockRef.current = true;
    setManualSubmitting(true);
    try {
      const res = await adminApi.createManualBooking({
        patientName: manualForm.patientName.trim(),
        mobile: manualForm.mobile.trim(),
        appointmentDate: manualForm.appointmentDate,
        session: manualForm.session,
      });
      setManualConfirmation(res.data);
      setActiveSession(res.data.session);
      setDateFilter(res.data.appointmentDate);
      await loadData();
    } catch (err) {
      setManualError(err.response?.data?.message || 'Unable to assign token.');
    } finally {
      setManualSubmitting(false);
      manualLockRef.current = false;
    }
  };

  const handlePrintManualToken = () => {
    if (!manualConfirmation) return;
    const w = window.open('', '_blank', 'width=420,height=560');
    if (!w) {
      window.print();
      return;
    }
    w.document.write(`
      <html>
        <head>
          <title>Token ${manualConfirmation.formattedToken}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; text-align: center; color: #0f172a; }
            .box { border: 2px dashed #1565c0; padding: 18px; border-radius: 12px; margin: 16px 0; }
            .tok { font-size: 42px; font-weight: 800; color: #1565c0; margin: 6px 0; }
            .row { text-align: left; margin: 8px 0; font-size: 14px; }
          </style>
        </head>
        <body>
          <h2>${manualConfirmation.clinic?.clinicName || 'Dr. Sanjay Tayade Clinic'}</h2>
          <p>${manualConfirmation.clinic?.doctorName || 'Dr. Sanjay Tayade'}</p>
          <div class="box">
            <div>TOKEN NUMBER</div>
            <div class="tok">${manualConfirmation.formattedToken}</div>
            <div>${manualConfirmation.sessionLabel} (${manualConfirmation.sessionTiming})</div>
          </div>
          <div class="row"><strong>Patient:</strong> ${manualConfirmation.patientName}</div>
          <div class="row"><strong>Mobile:</strong> ${manualConfirmation.mobile}</div>
          <div class="row"><strong>Date:</strong> ${manualConfirmation.readableDate}</div>
          <div class="row"><strong>Booking Ref:</strong> ${manualConfirmation.bookingReference}</div>
          <p style="margin-top:20px;font-size:12px;color:#475569;">Please wait for your turn.</p>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `);
    w.document.close();
  };

  const openEditModal = (apt) => {
    setEditPatient(apt);
    setEditForm({ patientName: apt.patientName, mobile: apt.mobile });
    setEditError('');
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditError('');
    if (editForm.patientName.trim().length < 2) {
      setEditError('Patient name must be at least 2 characters.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(editForm.mobile.trim())) {
      setEditError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setEditSaving(true);
    try {
      const res = await adminApi.updateDetails(editPatient._id, {
        patientName: editForm.patientName.trim(),
        mobile: editForm.mobile.trim(),
      });
      setFeedback({ type: 'success', text: res.message });
      setEditPatient(null);
      await loadData();
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update patient details.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleStatusChange = async (id, status, autoCompleteCurrent = false) => {
    setActionBusyId(id);
    setFeedback({ type: '', text: '' });
    try {
      const res = await adminApi.updateStatus(id, { status, autoCompleteCurrent });
      setFeedback({ type: 'success', text: res.message });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Unable to update appointment status.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const sessionData = dashboard ? dashboard[activeSession] : null;
  const current = sessionData?.currentlyConsulting;
  const nextWaiting = sessionData?.nextWaiting;

  const handleCallNext = async () => {
    if (!nextWaiting) return;
    await handleStatusChange(nextWaiting._id, 'In Progress', true);
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.65rem' }}>Doctor Queue &amp; Patient Dashboard</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Today (IST): {formatReadableDate(today)} &bull; Avg Consultation:{' '}
            {dashboard?.averageConsultationTime || 10} mins &bull; Upcoming Future:{' '}
            {dashboard?.upcomingFuture ?? 0}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={openManualModal}>
            <Plus size={18} />
            + Give Token to Patient
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadData}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {/* Independent Morning & Evening Session Tabs */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 22, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn ${activeSession === 'morning' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveSession('morning')}
        >
          <Sun size={17} />
          Morning Session (11:00 AM – 2:30 PM)
        </button>
        <button
          type="button"
          className={`btn ${activeSession === 'evening' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveSession('evening')}
        >
          <Moon size={17} />
          Evening Session (6:30 PM – 10:30 PM)
        </button>
      </div>

      {feedback.text && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          <AlertCircle size={18} />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Session Overview Stats */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))',
          gap: 14,
          marginBottom: 24,
        }}
      >
        <div className="queue-kpi">
          <div className="queue-kpi-label">Session Bookings</div>
          <div className="queue-kpi-value">{sessionData?.totalBookings ?? 0}</div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Available Tokens</div>
          <div className="queue-kpi-value" style={{ color: 'var(--primary)' }}>
            {sessionData?.availableTokens ?? 0}
            <span style={{ fontSize: '0.95rem', color: 'var(--text-light)', fontWeight: 600 }}>
              {' '}
              / {sessionData?.capacity ?? 0}
            </span>
          </div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Waiting</div>
          <div className="queue-kpi-value" style={{ color: 'var(--warning)' }}>
            {sessionData?.waiting ?? 0}
          </div>
        </div>
        <div className="queue-kpi queue-kpi-primary">
          <div className="queue-kpi-label">Current Patient</div>
          <div className="queue-kpi-value">{current ? current.formattedToken : 'None'}</div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Completed</div>
          <div className="queue-kpi-value" style={{ color: 'var(--success)' }}>
            {sessionData?.completed ?? 0}
          </div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Cancelled</div>
          <div className="queue-kpi-value" style={{ color: 'var(--danger)' }}>
            {sessionData?.cancelled ?? 0}
          </div>
        </div>
      </div>

      {/* Prominent Currently Consulting Section for Active Session */}
      <div
        className="card card-elevated"
        style={{
          marginBottom: 24,
          borderLeft: '5px solid var(--primary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 18,
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--primary)',
              fontWeight: 700,
              fontSize: '0.85rem',
              textTransform: 'uppercase',
            }}
          >
            <Stethoscope size={17} />
            {sessionData?.label || 'Session'} — Currently Consulting
          </div>
          {current ? (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Token {current.formattedToken} — {current.patientName}
              </div>
              <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                Mobile: {current.mobile} &bull; Booked at {formatTimeIST(current.bookingTime)}
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 8, color: 'var(--text-muted)' }}>
              No patient is currently In Progress in this session.{' '}
              {nextWaiting
                ? `Next waiting: Token ${nextWaiting.formattedToken} (${nextWaiting.patientName})`
                : 'No patients waiting in this session.'}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {current && (
            <>
              <button
                type="button"
                className="btn btn-success"
                disabled={actionBusyId === current._id}
                onClick={() => handleStatusChange(current._id, 'Completed')}
              >
                <CheckCircle2 size={17} />
                Mark as Completed
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={actionBusyId === current._id}
                onClick={() => handleStatusChange(current._id, 'Cancelled')}
              >
                <XCircle size={17} />
                Cancel Appointment
              </button>
            </>
          )}

          {nextWaiting && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={actionBusyId === nextWaiting._id}
              onClick={handleCallNext}
            >
              {current ? <SkipForward size={17} /> : <Play size={17} />}
              {current
                ? 'Move to Next Patient'
                : `Call Next (Token ${nextWaiting.formattedToken})`}
            </button>
          )}
        </div>
      </div>

      {/* Filters & Patient Management Table (Strictly Scoped to Active Session) */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <h2 style={{ fontSize: '1.2rem' }}>
            {activeSession === 'morning' ? 'Morning' : 'Evening'} Session Appointments
          </h2>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={16}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-light)',
                }}
              />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: 34, width: 'min(220px, 100%)' }}
                placeholder="Search name, mobile, token"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <input
              type="date"
              className="form-input"
              style={{ width: 'auto' }}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setDateFilter(dateFilter ? '' : today)}
            >
              {dateFilter ? 'Show All Dates' : 'Today Only'}
            </button>

            <select
              className="form-input"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="Waiting">Waiting</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Token</th>
                <th>Patient Name</th>
                <th>Mobile</th>
                <th>Date</th>
                <th>Booked Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>
                    Loading appointments...
                  </td>
                </tr>
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: 'var(--text-light)' }}>
                    No {activeSession} appointments match the selected filters.
                  </td>
                </tr>
              ) : (
                appointments.map((apt) => (
                  <tr key={apt._id}>
                    <td>
                      <strong style={{ color: 'var(--primary)' }}>{apt.formattedToken}</strong>
                    </td>
                    <td>{apt.patientName}</td>
                    <td>{apt.mobile}</td>
                    <td>{apt.appointmentDate}</td>
                    <td>{formatTimeIST(apt.bookingTime)}</td>
                    <td>
                      <AppointmentStatusBadge status={apt.status} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {apt.status === 'Waiting' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={actionBusyId === apt._id}
                            onClick={() => handleStatusChange(apt._id, 'In Progress')}
                          >
                            Start
                          </button>
                        )}
                        {apt.status === 'In Progress' && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            disabled={actionBusyId === apt._id}
                            onClick={() => handleStatusChange(apt._id, 'Completed')}
                          >
                            Complete
                          </button>
                        )}
                        {(apt.status === 'Waiting' || apt.status === 'In Progress') && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={actionBusyId === apt._id}
                            onClick={() => handleStatusChange(apt._id, 'Cancelled')}
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Edit patient details"
                          onClick={() => openEditModal(apt)}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="View details"
                          onClick={() => setSelectedPatient(apt)}
                        >
                          <Eye size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Token Assignment Modal */}
      {manualOpen && (
        <div className="modal-backdrop" onClick={() => setManualOpen(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: 520, maxHeight: '92vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 16,
              }}
            >
              <h2 style={{ fontSize: '1.28rem' }}>Assign Token to Patient</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setManualOpen(false)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {manualConfirmation ? (
              <div style={{ textAlign: 'center' }}>
                <div className="alert alert-success" style={{ justifyContent: 'center' }}>
                  <CheckCircle2 size={18} />
                  <strong>Token successfully assigned!</strong>
                </div>

                <div
                  style={{
                    padding: '16px 20px',
                    background: 'var(--bg)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px dashed var(--primary)',
                    marginBottom: 18,
                  }}
                >
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', fontWeight: 700 }}>
                    ASSIGNED TOKEN NUMBER
                  </div>
                  <div className="token-number-hero">{manualConfirmation.formattedToken}</div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary)' }}>
                    {manualConfirmation.sessionLabel} ({manualConfirmation.sessionTiming})
                  </div>
                </div>

                <div
                  style={{
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    fontSize: '0.92rem',
                    marginBottom: 20,
                  }}
                >
                  <div>
                    <strong>Patient Name:</strong> {manualConfirmation.patientName}
                  </div>
                  <div>
                    <strong>Appointment Date:</strong> {manualConfirmation.readableDate}
                  </div>
                  <div>
                    <strong>Session:</strong> {manualConfirmation.sessionLabel}
                  </div>
                  <div>
                    <strong>Consultation Timing:</strong> {manualConfirmation.sessionTiming} (IST)
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handlePrintManualToken}
                  >
                    <Printer size={16} />
                    Print Token Confirmation
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={openManualModal}
                  >
                    Assign Another
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setManualOpen(false)}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleManualSubmit} noValidate>
                {manualError && (
                  <div className="alert alert-error">
                    <AlertCircle size={18} />
                    <span>{manualError}</span>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Patient Full Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g., Suresh Patil"
                    value={manualForm.patientName}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, patientName: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">10-Digit Mobile Number</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    className="form-input"
                    placeholder="e.g., 9876543210"
                    value={manualForm.mobile}
                    onChange={(e) =>
                      setManualForm({
                        ...manualForm,
                        mobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                      })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Appointment Date</label>
                  <input
                    type="date"
                    className="form-input"
                    min={today}
                    value={manualForm.appointmentDate}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, appointmentDate: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Session Selection</label>
                  <div className="grid-2" style={{ gap: 10 }}>
                    {[
                      {
                        key: 'morning',
                        label: 'Morning: 11:00 AM – 2:30 PM',
                        info: manualAvail?.morning,
                      },
                      {
                        key: 'evening',
                        label: 'Evening: 6:30 PM – 10:30 PM',
                        info: manualAvail?.evening,
                      },
                    ].map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => setManualForm({ ...manualForm, session: s.key })}
                        style={{
                          textAlign: 'left',
                          padding: 10,
                          borderRadius: 'var(--radius-sm)',
                          border:
                            manualForm.session === s.key
                              ? '2px solid var(--primary)'
                              : '1px solid var(--border)',
                          background: manualForm.session === s.key ? '#eff6ff' : '#fff',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{s.label}</div>
                        {s.info && (
                          <div
                            style={{
                              fontSize: '0.76rem',
                              marginTop: 4,
                              color: s.info.availableTokens > 0 ? 'var(--success)' : 'var(--danger)',
                              fontWeight: 600,
                            }}
                          >
                            {s.info.availableTokens} / {s.info.capacity} tokens left
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  style={{ width: '100%' }}
                  disabled={manualSubmitting}
                >
                  {manualSubmitting ? 'Generating Token...' : 'Generate Token'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Edit Patient Modal */}
      {editPatient && (
        <div className="modal-backdrop" onClick={() => setEditPatient(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: 14 }}>Edit Token {editPatient.formattedToken}</h3>
            {editError && (
              <div className="alert alert-error">
                <AlertCircle size={17} />
                <span>{editError}</span>
              </div>
            )}
            <form onSubmit={handleEditSubmit}>
              <div className="form-group">
                <label className="form-label">Patient Full Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.patientName}
                  onChange={(e) => setEditForm({ ...editForm, patientName: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">10-Digit Mobile Number</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className="form-input"
                  value={editForm.mobile}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      mobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                    })
                  }
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditPatient(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={editSaving}>
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patient Detail Modal */}
      {selectedPatient && (
        <div className="modal-backdrop" onClick={() => setSelectedPatient(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: 14 }}>Token {selectedPatient.formattedToken} Details</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.92rem' }}>
              <div>
                <strong>Session:</strong>{' '}
                {selectedPatient.session === 'evening'
                  ? 'Evening Session (6:30 PM – 10:30 PM)'
                  : 'Morning Session (11:00 AM – 2:30 PM)'}
              </div>
              <div>
                <strong>Patient:</strong> {selectedPatient.patientName}
              </div>
              <div>
                <strong>Mobile:</strong> {selectedPatient.mobile}
              </div>
              <div>
                <strong>Appointment Date:</strong> {formatReadableDate(selectedPatient.appointmentDate)}
              </div>
              <div>
                <strong>Booking Time:</strong> {formatTimeIST(selectedPatient.bookingTime)}
              </div>
              <div>
                <strong>Status:</strong> {selectedPatient.status}
              </div>
              {selectedPatient.bookingReference && (
                <div>
                  <strong>Booking Reference:</strong> {selectedPatient.bookingReference}
                </div>
              )}
            </div>
            <div style={{ marginTop: 20, textAlign: 'right' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setSelectedPatient(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
