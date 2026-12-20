import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  User,
  Phone,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
} from 'lucide-react';
import { appointmentApi } from '../services/api';
import { getTodayIST, getWeekdayIST, formatReadableDate } from '../utils/dateUtils';

export default function BookingForm({ settings, onBooked }) {
  const navigate = useNavigate();
  const todayIST = getTodayIST();

  const [patientName, setPatientName] = useState('');
  const [mobile, setMobile] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(todayIST);
  const [session, setSession] = useState('morning');
  const [availability, setAvailability] = useState(null);
  const [availLoading, setAvailLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [existingAppointmentId, setExistingAppointmentId] = useState(null);
  const submitLockRef = useRef(false);

  const bookingDisabled = settings && !settings.bookingEnabled;
  const futureDisabled = settings && !settings.futureBookingEnabled;

  const selectedWeekday = getWeekdayIST(appointmentDate);
  const isWorkingDay =
    !settings?.workingDays || settings.workingDays.includes(selectedWeekday);

  useEffect(() => {
    if (!appointmentDate || appointmentDate < todayIST) return;
    let active = true;
    setAvailLoading(true);
    appointmentApi
      .getAvailability(appointmentDate)
      .then((res) => {
        if (!active) return;
        setAvailability(res.data);
        // Auto-switch to evening if morning has ended for today and evening is open
        if (!res.data.morning.isOpen && res.data.evening.isOpen) {
          setSession('evening');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAvailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appointmentDate, todayIST, settings?.averageConsultationTime, settings?.bookingEnabled]);

  const selectedSessionInfo = availability ? availability[session] : null;

  const validate = () => {
    const trimmedName = patientName.trim();
    const trimmedMobile = mobile.trim();

    if (trimmedName.length < 2) {
      return 'Please enter the patient full name (at least 2 characters).';
    }
    if (!/^[6-9]\d{9}$/.test(trimmedMobile)) {
      return 'Please enter a valid 10-digit Indian mobile number (starting with 6-9).';
    }
    if (!appointmentDate || appointmentDate < todayIST) {
      return 'Past dates cannot be selected.';
    }
    if (futureDisabled && appointmentDate > todayIST) {
      return 'Future date bookings are currently disabled. Please select today.';
    }
    if (!isWorkingDay) {
      return `The clinic is closed on ${selectedWeekday}s. Please choose a working day.`;
    }
    if (selectedSessionInfo && !selectedSessionInfo.isOpen) {
      return selectedSessionInfo.closedReason || 'Selected session is not available.';
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;

    setError('');
    setExistingAppointmentId(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const res = await appointmentApi.book({
        patientName: patientName.trim(),
        mobile: mobile.trim(),
        appointmentDate,
        session,
      });

      if (onBooked) {
        onBooked(res.data);
      }
      navigate(`/confirmation/${res.data.id}`, { state: { appointment: res.data } });
    } catch (err) {
      const data = err.response?.data;
      setError(data?.message || 'Could not complete booking. Please try again.');
      if (data?.existingAppointmentId) {
        setExistingAppointmentId(data.existingAppointmentId);
      }
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  return (
    <div className="card card-elevated">
      <div style={{ marginBottom: 18 }}>
        <h3 style={{ fontSize: '1.35rem', marginBottom: 4 }}>Book Your Clinic Token</h3>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          {settings?.doctorName || 'Dr. Sanjay Tayade'} &bull; Select date and consultation session.
        </p>
      </div>

      {bookingDisabled && (
        <div className="alert alert-warning">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Bookings Paused:</strong> Online token booking is currently disabled by the
            clinic. Please contact {settings?.contactNumber}.
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div>{error}</div>
            {existingAppointmentId && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ marginTop: 8 }}
                onClick={() => navigate(`/confirmation/${existingAppointmentId}`)}
              >
                View Existing Token
              </button>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="patientName">
            1. Patient Full Name
          </label>
          <div style={{ position: 'relative' }}>
            <User
              size={17}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-light)',
              }}
            />
            <input
              id="patientName"
              type="text"
              className="form-input"
              style={{ paddingLeft: 38 }}
              placeholder="e.g., Rahul Sharma"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              disabled={bookingDisabled || submitting}
              required
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="mobile">
            2. 10-Digit Mobile Number (India)
          </label>
          <div style={{ position: 'relative' }}>
            <Phone
              size={17}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-light)',
              }}
            />
            <input
              id="mobile"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              className="form-input"
              style={{ paddingLeft: 38 }}
              placeholder="e.g., 9876543210"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              disabled={bookingDisabled || submitting}
              required
            />
          </div>
          <span className="form-hint">Use this number to verify and track your live token.</span>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="appointmentDate">
            3. Appointment Date
          </label>
          <div style={{ position: 'relative' }}>
            <Calendar
              size={17}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-light)',
              }}
            />
            <input
              id="appointmentDate"
              type="date"
              className="form-input"
              style={{ paddingLeft: 38 }}
              min={todayIST}
              max={futureDisabled ? todayIST : undefined}
              value={appointmentDate}
              onChange={(e) => setAppointmentDate(e.target.value)}
              disabled={bookingDisabled || submitting}
              required
            />
          </div>
          <span className="form-hint">
            Selected: {formatReadableDate(appointmentDate)} ({selectedWeekday})
            {!isWorkingDay && (
              <span style={{ color: 'var(--danger)', fontWeight: 600 }}> — Clinic Closed</span>
            )}
          </span>
        </div>

        <div className="form-group">
          <label className="form-label">4. Select Consultation Session (IST)</label>
          <div className="grid-2" style={{ gap: 10 }}>
            {[
              {
                key: 'morning',
                title: 'Morning Session',
                timing: '11:00 AM – 2:30 PM',
                icon: Sun,
                info: availability?.morning,
              },
              {
                key: 'evening',
                title: 'Evening Session',
                timing: '6:30 PM – 10:30 PM',
                icon: Moon,
                info: availability?.evening,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isSelected = session === item.key;
              const isClosed = item.info && !item.info.isOpen;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSession(item.key)}
                  disabled={bookingDisabled || submitting}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    border: isSelected
                      ? '2px solid var(--primary)'
                      : '1px solid var(--border)',
                    background: isSelected ? '#eff6ff' : '#ffffff',
                    opacity: isClosed ? 0.72 : 1,
                    transition: 'var(--transition)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.92rem', color: isSelected ? 'var(--primary)' : 'var(--text-main)' }}>
                    <Icon size={16} />
                    <span>{item.title}</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    {item.timing}
                  </div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, marginTop: 6, color: isClosed ? 'var(--danger)' : 'var(--success)' }}>
                    {availLoading
                      ? 'Checking tokens...'
                      : item.info
                      ? item.info.isOpen
                        ? `${item.info.availableTokens} / ${item.info.capacity} tokens available`
                        : item.info.closedReason || 'Unavailable'
                      : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-lg"
          style={{ width: '100%', marginTop: 8 }}
          disabled={
            bookingDisabled ||
            submitting ||
            (selectedSessionInfo && !selectedSessionInfo.isOpen)
          }
        >
          {submitting
            ? 'Generating Token...'
            : `Confirm ${session === 'morning' ? 'Morning' : 'Evening'} Token`}
          <ArrowRight size={18} />
        </button>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            justifyContent: 'center',
            marginTop: 12,
            fontSize: '0.8rem',
            color: 'var(--text-light)',
          }}
        >
          <CheckCircle2 size={14} color="var(--success)" />
          <span>Separate Morning (M) &amp; Evening (E) queues &bull; Instant live tracking</span>
        </div>
      </form>
    </div>
  );
}
