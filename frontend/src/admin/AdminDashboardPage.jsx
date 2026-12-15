import { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
import { adminApi } from '../services/api';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { getTodayIST, formatReadableDate, formatTimeIST } from '../utils/dateUtils';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export default function AdminDashboardPage() {
  const today = getTodayIST();
  const [dashboard, setDashboard] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [dateFilter, setDateFilter] = useState(today);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [selectedPatient, setSelectedPatient] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [dashRes, listRes] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getAppointments({
          date: dateFilter || 'all',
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
  }, [dateFilter, statusFilter, searchTerm]);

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

  const handleCallNext = async () => {
    if (!dashboard?.nextWaiting) return;
    await handleStatusChange(dashboard.nextWaiting._id, 'In Progress', true);
  };

  const stats = dashboard?.stats || {};
  const current = dashboard?.currentlyConsulting;
  const nextWaiting = dashboard?.nextWaiting;

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 22,
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.65rem' }}>Doctor Queue & Patient Dashboard</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Today (IST): {formatReadableDate(today)} &bull; Daily Limit: {dashboard?.dailyTokenLimit || 60}
          </p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={loadData}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {feedback.text && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          <AlertCircle size={18} />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Overview Stats */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 14,
          marginBottom: 24,
        }}
      >
        <div className="queue-kpi">
          <div className="queue-kpi-label">Today&apos;s Total</div>
          <div className="queue-kpi-value">{stats.todayTotal ?? 0}</div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Waiting</div>
          <div className="queue-kpi-value" style={{ color: 'var(--warning)' }}>
            {stats.waiting ?? 0}
          </div>
        </div>
        <div className="queue-kpi queue-kpi-primary">
          <div className="queue-kpi-label">In Progress</div>
          <div className="queue-kpi-value">{stats.inProgress ?? 0}</div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Completed</div>
          <div className="queue-kpi-value" style={{ color: 'var(--success)' }}>
            {stats.completed ?? 0}
          </div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Cancelled</div>
          <div className="queue-kpi-value" style={{ color: 'var(--danger)' }}>
            {stats.cancelled ?? 0}
          </div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Upcoming Future</div>
          <div className="queue-kpi-value">{stats.upcomingFuture ?? 0}</div>
        </div>
      </div>

      {/* Prominent Currently Consulting Section */}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--primary)', fontWeight: 700, fontSize: '0.85rem', textTransform: 'uppercase' }}>
            <Stethoscope size={17} />
            Currently Consulting Patient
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
              No patient is currently In Progress.{' '}
              {nextWaiting
                ? `Next waiting: Token ${nextWaiting.formattedToken} (${nextWaiting.patientName})`
                : 'No patients waiting today.'}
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
              {current ? 'Move to Next Patient' : `Call Next (Token ${nextWaiting.formattedToken})`}
            </button>
          )}
        </div>
      </div>

      {/* Filters & Patient Management Table */}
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
          <h2 style={{ fontSize: '1.2rem' }}>Patient Appointments</h2>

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
                style={{ paddingLeft: 34, width: 220 }}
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
                    No appointments match the selected filters.
                  </td>
                </tr>
              ) : (
                appointments.map((apt) => (
                  <tr key={apt._id}>
                    <td>
                      <strong style={{ color: 'var(--primary)' }}>#{apt.formattedToken}</strong>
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

      {/* Patient Detail Modal */}
      {selectedPatient && (
        <div className="modal-backdrop" onClick={() => setSelectedPatient(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: 14 }}>
              Token #{selectedPatient.formattedToken} Details
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.92rem' }}>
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
