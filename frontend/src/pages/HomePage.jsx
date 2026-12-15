import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Stethoscope,
  Clock,
  MapPin,
  Phone,
  Award,
  CalendarCheck,
  Users,
  Search,
  Activity,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import BookingForm from '../components/BookingForm';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { useLiveQueue } from '../hooks/useLiveQueue';
import { appointmentApi } from '../services/api';
import { getTodayIST, formatReadableDate } from '../utils/dateUtils';

export default function HomePage({ settings }) {
  const todayIST = getTodayIST();
  const { queue, connectionMode } = useLiveQueue(todayIST);

  // Check token state
  const [checkMobile, setCheckMobile] = useState('');
  const [checkDate, setCheckDate] = useState(todayIST);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');
  const [checkedTokens, setCheckedTokens] = useState(null);

  const handleCheckToken = async (e) => {
    e.preventDefault();
    setCheckError('');
    setCheckedTokens(null);

    if (!/^[6-9]\d{9}$/.test(checkMobile.trim())) {
      setCheckError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setChecking(true);
    try {
      const res = await appointmentApi.check(checkMobile.trim(), checkDate);
      setCheckedTokens(res.data);
    } catch (err) {
      setCheckError(err.response?.data?.message || 'No token found for this mobile and date.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div>
      {/* 2. Hero Section with Doctor Details */}
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <div className="hero-pill">
              <span className="pulse-dot" />
              <span>Live Token Booking Open &bull; {settings?.clinicName || 'Clinic'}</span>
            </div>
            <h1>Skip the Waiting Room. Book Your Clinic Token Online.</h1>
            <p>
              Consult directly with <strong>{settings?.doctorName || 'our doctor'}</strong> with
              instant digital token generation, live turn notifications, and real-time queue
              tracking from home.
            </p>
            <div className="hero-cta-group">
              <a href="#book-token" className="btn btn-lg" style={{ background: '#ffffff', color: 'var(--secondary)' }}>
                <CalendarCheck size={19} />
                Book Token Now
              </a>
              <Link
                to="/queue"
                className="btn btn-lg"
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: '#ffffff',
                  borderColor: 'rgba(255,255,255,0.35)',
                }}
              >
                <Activity size={19} />
                View Live Queue
              </Link>
            </div>
          </div>

          <div className="hero-doctor-card">
            <div className="doctor-avatar">
              <Stethoscope size={32} />
            </div>
            <h2 style={{ fontSize: '1.35rem', marginBottom: 4 }}>
              {settings?.doctorName || 'Dr. Rajesh Sharma'}
            </h2>
            <p style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.94rem' }}>
              {settings?.specialization || 'General Physician'}
            </p>
            <div className="info-list">
              <div className="info-row">
                <Award size={18} />
                <span>{settings?.qualification || 'MBBS, MD'}</span>
              </div>
              <div className="info-row">
                <Clock size={18} />
                <span>
                  Timings: {settings?.openingTime || '09:00'} – {settings?.closingTime || '20:00'} IST
                </span>
              </div>
              <div className="info-row">
                <MapPin size={18} />
                <span>{settings?.address || 'Loading clinic address...'}</span>
              </div>
              <div className="info-row">
                <Phone size={18} />
                <span>{settings?.contactNumber || '---'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 & 4. Doctor Information & Clinic Timings / Address */}
      <section className="section">
        <div className="container grid-2">
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Stethoscope size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.15rem' }}>Doctor Information</h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-light)' }}>
                  Single-Doctor Dedicated Consultation
                </span>
              </div>
            </div>
            <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>
              <strong>{settings?.doctorName}</strong> ({settings?.qualification}) specializes in{' '}
              {settings?.specialization}. Every patient receives dedicated consultation time (~
              {settings?.averageConsultationTime || 10} mins average) with transparent queue
              visibility.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span className="badge badge-inprogress">
                Max {settings?.dailyTokenLimit || 60} Tokens / Day
              </span>
              <span className="badge badge-completed">
                ~{settings?.averageConsultationTime || 10} Mins / Patient
              </span>
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Clock size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.15rem' }}>Clinic Timings & Address</h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-light)' }}>
                  Asia/Kolkata (IST) Schedule
                </span>
              </div>
            </div>
            <div className="info-list" style={{ marginTop: 0 }}>
              <div className="info-row">
                <Clock size={18} />
                <div>
                  <strong>Hours:</strong> {settings?.openingTime || '09:00'} to{' '}
                  {settings?.closingTime || '20:00'}
                </div>
              </div>
              <div className="info-row">
                <CalendarCheck size={18} />
                <div>
                  <strong>Working Days:</strong>{' '}
                  {(settings?.workingDays || []).join(', ') || 'Monday - Saturday'}
                </div>
              </div>
              <div className="info-row">
                <MapPin size={18} />
                <div>
                  <strong>Address:</strong> {settings?.address}
                </div>
              </div>
              <div className="info-row">
                <Phone size={18} />
                <div>
                  <strong>Helpline:</strong> {settings?.contactNumber}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Book Appointment Section & 6. Live Patient Queue Preview */}
      <section id="book-token" className="section section-alt">
        <div className="container">
          <div className="section-header">
            <h2>Book Appointment Token & Live Queue</h2>
            <p>
              Select today or an upcoming working day to reserve your token number, and monitor the
              live clinic queue in real time.
            </p>
          </div>

          <div className="grid-2" style={{ alignItems: 'start' }}>
            <BookingForm settings={settings} />

            {/* 6. Live Patient Queue Section */}
            <div className="card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 18,
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Users size={22} color="var(--primary)" />
                  <h3 style={{ fontSize: '1.2rem' }}>Live Patient Queue</h3>
                </div>
                <span className="badge badge-completed">
                  <span className="pulse-dot" style={{ width: 7, height: 7 }} />
                  {connectionMode === 'realtime' ? 'Live Sync' : 'Auto Refresh'}
                </span>
              </div>

              <div className="grid-2" style={{ gap: 14, marginBottom: 18 }}>
                <div className="queue-kpi queue-kpi-primary">
                  <div className="queue-kpi-label">Currently Consulting</div>
                  <div className="queue-kpi-value">
                    {queue?.currentlyConsulting
                      ? `Token ${queue.currentlyConsulting.formattedToken}`
                      : '---'}
                  </div>
                  {queue?.currentlyConsulting && (
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      {queue.currentlyConsulting.patientFirstName}
                    </div>
                  )}
                </div>

                <div className="queue-kpi">
                  <div className="queue-kpi-label">Next Patient</div>
                  <div className="queue-kpi-value">
                    {queue?.nextToken ? `Token ${queue.nextToken.formattedToken}` : '---'}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    Waiting: {queue?.waitingCount ?? 0}
                  </div>
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 14,
                  marginBottom: 18,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.9rem',
                }}
              >
                <span>Completed Today</span>
                <strong>{queue?.completedCount ?? 0} Patients</strong>
              </div>

              <Link to="/queue" className="btn btn-outline" style={{ width: '100%' }}>
                Open Full Live Queue & Track My Token
                <ArrowRight size={17} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Check Token Section */}
      <section id="check-token" className="section">
        <div className="container" style={{ maxWidth: 740 }}>
          <div className="section-header">
            <h2>Check Your Booked Token</h2>
            <p>
              Already booked? Enter your 10-digit mobile number and appointment date to view your
              token status and confirmation.
            </p>
          </div>

          <div className="card card-elevated">
            <form onSubmit={handleCheckToken}>
              <div className="grid-2" style={{ gap: 16 }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="checkMobile">
                    Mobile Number
                  </label>
                  <input
                    id="checkMobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    className="form-input"
                    placeholder="10-digit mobile number"
                    value={checkMobile}
                    onChange={(e) => setCheckMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="checkDate">
                    Appointment Date
                  </label>
                  <input
                    id="checkDate"
                    type="date"
                    className="form-input"
                    value={checkDate}
                    onChange={(e) => setCheckDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', marginTop: 18 }}
                disabled={checking}
              >
                <Search size={17} />
                {checking ? 'Searching...' : 'Check My Token'}
              </button>
            </form>

            {checkError && (
              <div className="alert alert-error" style={{ marginTop: 16, marginBottom: 0 }}>
                <AlertCircle size={18} />
                <span>{checkError}</span>
              </div>
            )}

            {checkedTokens && checkedTokens.length > 0 && (
              <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {checkedTokens.map((apt) => (
                  <div
                    key={apt.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      padding: 16,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      background: 'var(--bg)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <strong style={{ fontSize: '1.15rem', color: 'var(--primary)' }}>
                          Token {apt.formattedToken}
                        </strong>
                        <AppointmentStatusBadge status={apt.status} />
                      </div>
                      <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: 4 }}>
                        {apt.patientName} &bull; {formatReadableDate(apt.appointmentDate)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Link to={`/confirmation/${apt.id}`} className="btn btn-outline btn-sm">
                        <CheckCircle2 size={15} />
                        Confirmation
                      </Link>
                      <Link
                        to={`/queue?token=${apt.tokenNumber}&date=${apt.appointmentDate}`}
                        className="btn btn-primary btn-sm"
                      >
                        Track Queue
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
