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
  Navigation,
  Sun,
  Moon,
} from 'lucide-react';
import BookingForm from '../components/BookingForm';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { useLiveQueue } from '../hooks/useLiveQueue';
import { appointmentApi } from '../services/api';
import { getTodayIST, formatReadableDate } from '../utils/dateUtils';

const VERIFIED_MAPS_LINK =
  'https://www.google.com/maps/search/?api=1&query=Dr.+Sanjay+Tayade+Clinic,+Shop+No.+01,+Chitrakut+Co-Operative+Housing+Society,+Near+Shiv+Sena+Shaka+166,+GTB+Nagar,+Mumbai,+Maharashtra';

const VERIFIED_MAPS_EMBED =
  'https://maps.google.com/maps?q=Dr.+Sanjay+Tayade+Clinic,+Shop+No.+01,+Chitrakut+Co-Operative+Housing+Society,+Near+Shiv+Sena+Shaka+166,+GTB+Nagar,+Mumbai,+Maharashtra&t=&z=16&ie=UTF8&iwloc=&output=embed';

export default function HomePage({ settings }) {
  const todayIST = getTodayIST();
  const [liveSession, setLiveSession] = useState('morning');
  const { queue, connectionMode } = useLiveQueue(todayIST, liveSession);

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

  const mapsUrl = settings?.googleMapsUrl || VERIFIED_MAPS_LINK;
  const clinicAddress =
    settings?.address ||
    'Shop No. 01, Chitrakut Co-Operative Housing Society, Near Shiv Sena Shaka - 166, GTB Nagar, Mumbai, Maharashtra';
  const morningCap = settings?.morningCapacity ?? Math.floor(210 / (settings?.averageConsultationTime || 10));
  const eveningCap = settings?.eveningCapacity ?? Math.floor(240 / (settings?.averageConsultationTime || 10));

  return (
    <div>
      {/* 2. Hero Section with Dr. Sanjay Tayade Details */}
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <div className="hero-pill">
              <span className="pulse-dot" />
              <span>Live Token Booking Open &bull; GTB Nagar, Mumbai</span>
            </div>
            <h1>{settings?.doctorName || 'Dr. Sanjay Tayade'} — Online Clinic Token Booking</h1>
            <p>
              Book your Morning or Evening consultation token online with{' '}
              <strong>{settings?.doctorName || 'Dr. Sanjay Tayade'}</strong>, track your live
              queue position, and receive real-time turn notifications.
            </p>
            <div className="hero-cta-group">
              <a
                href="#book-token"
                className="btn btn-lg"
                style={{ background: '#ffffff', color: 'var(--secondary)' }}
              >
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
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-lg"
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: '#ffffff',
                  borderColor: 'rgba(255,255,255,0.35)',
                }}
              >
                <Navigation size={19} />
                Get Directions
              </a>
            </div>
          </div>

          <div className="hero-doctor-card">
            <div className="doctor-avatar">
              <Stethoscope size={32} />
            </div>
            <h2 style={{ fontSize: '1.35rem', marginBottom: 4 }}>
              {settings?.doctorName || 'Dr. Sanjay Tayade'}
            </h2>
            <p style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.94rem' }}>
              {settings?.specialization || 'General Physician & Family Medicine'}
            </p>
            <div className="info-list">
              <div className="info-row">
                <Award size={18} />
                <span>{settings?.qualification || 'MBBS'}</span>
              </div>
              <div className="info-row">
                <Sun size={18} />
                <span>
                  <strong>Morning:</strong> 11:00 AM – 2:30 PM (IST)
                </span>
              </div>
              <div className="info-row">
                <Moon size={18} />
                <span>
                  <strong>Evening:</strong> 6:30 PM – 10:30 PM (IST)
                </span>
              </div>
              <div className="info-row">
                <MapPin size={18} />
                <span>{clinicAddress}</span>
              </div>
              <div className="info-row">
                <Phone size={18} />
                <span>{settings?.contactNumber || '+91 98920 52395'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 & 4. Doctor Profile & Consultation Timings */}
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
                <h3 style={{ fontSize: '1.15rem' }}>Doctor Profile</h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-light)' }}>
                  Single-Doctor Dedicated Consultation
                </span>
              </div>
            </div>
            <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>
              <strong>{settings?.doctorName || 'Dr. Sanjay Tayade'}</strong> (
              {settings?.qualification || 'MBBS'}) provides attentive primary and family healthcare
              at <strong>{settings?.clinicName || 'Dr. Sanjay Tayade Clinic'}</strong>, GTB Nagar,
              Mumbai. Separate Morning and Evening token queues keep waiting times predictable (~
              {settings?.averageConsultationTime || 10} mins/patient).
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span className="badge badge-inprogress">Morning Capacity: {morningCap} Tokens</span>
              <span className="badge badge-inprogress">Evening Capacity: {eveningCap} Tokens</span>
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
                <h3 style={{ fontSize: '1.15rem' }}>Consultation Timings (IST)</h3>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-light)' }}>
                  Two Independent Daily Sessions
                </span>
              </div>
            </div>
            <div className="info-list" style={{ marginTop: 0 }}>
              <div className="info-row">
                <Sun size={18} />
                <div>
                  <strong>Morning Session:</strong> 11:00 AM – 2:30 PM (Tokens M001, M002...)
                </div>
              </div>
              <div className="info-row">
                <Moon size={18} />
                <div>
                  <strong>Evening Session:</strong> 6:30 PM – 10:30 PM (Tokens E001, E002...)
                </div>
              </div>
              <div className="info-row">
                <CalendarCheck size={18} />
                <div>
                  <strong>Working Days:</strong>{' '}
                  {(settings?.workingDays || []).join(', ') || 'Monday – Saturday'}
                </div>
              </div>
              <div className="info-row">
                <MapPin size={18} />
                <div>
                  <strong>Address:</strong> {clinicAddress}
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
            <h2>Book Appointment Token &amp; Live Queue</h2>
            <p>
              Select your preferred date and Morning or Evening session to reserve your token, and
              monitor the live clinic queue in real time.
            </p>
          </div>

          <div className="grid-2" style={{ alignItems: 'start' }}>
            <BookingForm settings={settings} />

            {/* Live Patient Queue Section */}
            <div className="card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 14,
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

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${liveSession === 'morning' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ flex: '1 1 150px' }}
                  onClick={() => setLiveSession('morning')}
                >
                  <Sun size={14} />
                  Morning (11 AM – 2:30 PM)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${liveSession === 'evening' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ flex: '1 1 150px' }}
                  onClick={() => setLiveSession('evening')}
                >
                  <Moon size={14} />
                  Evening (6:30 PM – 10:30 PM)
                </button>
              </div>

              <div className="grid-2" style={{ gap: 14, marginBottom: 18 }}>
                <div className="queue-kpi queue-kpi-primary">
                  <div className="queue-kpi-label">Currently Consulting</div>
                  <div className="queue-kpi-value">
                    {queue?.currentlyConsulting
                      ? queue.currentlyConsulting.formattedToken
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
                    {queue?.nextToken ? queue.nextToken.formattedToken : '---'}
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
                <span>Completed ({queue?.sessionLabel || 'Session'})</span>
                <strong>{queue?.completedCount ?? 0} Patients</strong>
              </div>

              <Link to="/queue" className="btn btn-outline" style={{ width: '100%' }}>
                Open Full Live Queue &amp; Track My Token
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
              Morning or Evening token status.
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
                        {apt.patientName} &bull; {apt.sessionLabel} ({apt.sessionTiming}) &bull;{' '}
                        {formatReadableDate(apt.appointmentDate)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Link to={`/confirmation/${apt.id}`} className="btn btn-outline btn-sm">
                        <CheckCircle2 size={15} />
                        Confirmation
                      </Link>
                      <Link
                        to={`/track/${apt.bookingReference}`}
                        className="btn btn-primary btn-sm"
                      >
                        Track Alerts
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 8. Contact & Verified Google Maps Location Section */}
      <section id="location" className="section section-alt">
        <div className="container">
          <div className="section-header">
            <h2>Clinic Location &amp; Directions</h2>
            <p>
              Visit {settings?.clinicName || 'Dr. Sanjay Tayade Clinic'} in GTB Nagar, Mumbai.
            </p>
          </div>

          <div className="grid-2" style={{ alignItems: 'stretch' }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', marginBottom: 12 }}>
                  {settings?.clinicName || 'Dr. Sanjay Tayade Clinic'}
                </h3>
                <div className="info-list" style={{ marginTop: 0 }}>
                  <div className="info-row">
                    <Stethoscope size={18} />
                    <div>
                      <strong>Doctor:</strong> {settings?.doctorName || 'Dr. Sanjay Tayade'} (
                      {settings?.qualification || 'MBBS'})
                    </div>
                  </div>
                  <div className="info-row">
                    <MapPin size={18} />
                    <div>
                      <strong>Address:</strong> {clinicAddress}
                    </div>
                  </div>
                  <div className="info-row">
                    <Phone size={18} />
                    <div>
                      <strong>Phone:</strong> {settings?.contactNumber || '+91 98920 52395'}
                    </div>
                  </div>
                  <div className="info-row">
                    <Clock size={18} />
                    <div>
                      <div>
                        <strong>Morning:</strong> 11:00 AM – 2:30 PM (IST)
                      </div>
                      <div>
                        <strong>Evening:</strong> 6:30 PM – 10:30 PM (IST)
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-lg"
                style={{ marginTop: 22 }}
              >
                <Navigation size={18} />
                Get Directions in Google Maps
              </a>
            </div>

            <div className="card" style={{ padding: 0, overflow: 'hidden', minHeight: 320 }}>
              <iframe
                title="Dr. Sanjay Tayade Clinic Location"
                src={VERIFIED_MAPS_EMBED}
                width="100%"
                height="100%"
                style={{ border: 0, minHeight: 320, display: 'block' }}
                allowFullScreen=""
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
