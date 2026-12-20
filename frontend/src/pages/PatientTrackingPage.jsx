import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  ShieldCheck,
  Bell,
  Clock,
  Activity,
  CheckCircle2,
  AlertCircle,
  Wifi,
  ArrowLeft,
  X,
} from 'lucide-react';
import { appointmentApi } from '../services/api';
import NotificationBell from '../components/NotificationBell';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { formatReadableDate, formatTimeIST } from '../utils/dateUtils';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export default function PatientTrackingPage() {
  const { bookingRef: paramRef } = useParams();
  const location = useLocation();
  const preloadedApt = location.state?.appointment || null;

  const [bookingRef, setBookingRef] = useState(
    (paramRef || preloadedApt?.bookingReference || '').toUpperCase()
  );
  const [mobile, setMobile] = useState(preloadedApt?.mobile || '');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [verifiedData, setVerifiedData] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);

  const browserSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [browserPermission, setBrowserPermission] = useState(
    browserSupported ? window.Notification.permission : 'unsupported'
  );

  const socketRef = useRef(null);

  const requestBrowserPermission = async () => {
    if (!browserSupported) return;
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPermission(result);
    } catch {
      // Ignore permission prompt errors
    }
  };

  const triggerBrowserNotification = useCallback(
    (notif) => {
      if (!browserSupported || window.Notification.permission !== 'granted') return;
      try {
        new window.Notification(notif.title, {
          body: notif.message,
          tag: notif.id,
        });
      } catch {
        // Ignore browser notification errors
      }
    },
    [browserSupported]
  );

  const verifyAndLoad = useCallback(async (refCode, mob) => {
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await appointmentApi.verifyTracking(refCode.trim().toUpperCase(), mob.trim());
      setVerifiedData(res.data);
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch (err) {
      setVerifyError(
        err.response?.data?.message || 'Verification failed. Check your reference & mobile.'
      );
    } finally {
      setVerifying(false);
    }
  }, []);

  // Auto-verify if navigated directly from ConfirmationPage with mobile in state
  useEffect(() => {
    if (preloadedApt?.bookingReference && preloadedApt?.mobile && !verifiedData) {
      verifyAndLoad(preloadedApt.bookingReference, preloadedApt.mobile);
    }
  }, [preloadedApt, verifiedData, verifyAndLoad]);

  // Connect & maintain Socket.IO patient room once verified
  useEffect(() => {
    if (!verifiedData?.appointment) return;

    const apt = verifiedData.appointment;
    const socket = io(SOCKET_URL, {
      query: { date: apt.appointmentDate },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
    });

    socketRef.current = socket;

    const subscribePatient = () => {
      socket.emit('patient:subscribe', {
        bookingReference: apt.bookingReference,
        mobile: apt.mobile,
      });
    };

    socket.on('connect', () => {
      setSocketConnected(true);
      subscribePatient();
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('patient:sync', (payload) => {
      if (payload.position) {
        setVerifiedData((prev) =>
          prev
            ? {
                ...prev,
                position: payload.position,
                appointment: {
                  ...prev.appointment,
                  status: payload.position.status,
                },
              }
            : prev
        );
      }
      if (Array.isArray(payload.notifications)) {
        setNotifications(payload.notifications);
        setUnreadCount(payload.unreadCount || 0);
      }
    });

    socket.on('queue:updated', () => {
      // Re-sync patient's position whenever the clinic queue updates
      subscribePatient();
    });

    socket.on('patient:notification', (notif) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === notif.id)) return prev;
        return [notif, ...prev];
      });
      setUnreadCount((prev) => prev + 1);
      setLiveToast(notif);
      triggerBrowserNotification(notif);
      subscribePatient();
    });

    return () => {
      socket.disconnect();
    };
  }, [verifiedData?.appointment?.id, triggerBrowserNotification]);

  const handleVerifySubmit = (e) => {
    e.preventDefault();
    if (!bookingRef.trim()) {
      setVerifyError('Please enter your booking reference (e.g. CLN-1A2B3C4D).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(mobile.trim())) {
      setVerifyError('Please enter your 10-digit Indian mobile number.');
      return;
    }
    verifyAndLoad(bookingRef, mobile);
  };

  const handleMarkRead = async (notificationId) => {
    if (!verifiedData?.appointment) return;
    try {
      const res = await appointmentApi.markNotificationsRead({
        bookingReference: verifiedData.appointment.bookingReference,
        mobile: verifiedData.appointment.mobile,
        notificationId,
      });
      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    if (!verifiedData?.appointment) return;
    try {
      const res = await appointmentApi.markNotificationsRead({
        bookingReference: verifiedData.appointment.bookingReference,
        mobile: verifiedData.appointment.mobile,
      });
      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } catch {
      // ignore
    }
  };

  if (!verifiedData) {
    return (
      <div className="container section" style={{ maxWidth: 520 }}>
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: 'var(--primary)',
            fontWeight: 600,
            marginBottom: 16,
          }}
        >
          <ArrowLeft size={16} />
          Back to Clinic Home
        </Link>

        <div className="card card-elevated" style={{ padding: 28 }}>
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <div
              style={{
                width: 50,
                height: 50,
                borderRadius: 14,
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 10,
              }}
            >
              <ShieldCheck size={26} />
            </div>
            <h1 style={{ fontSize: '1.45rem', marginBottom: 6 }}>Patient Token Tracking</h1>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Verify your booking reference and mobile number to view your live turn status and
              receive instant notifications.
            </p>
          </div>

          {verifyError && (
            <div className="alert alert-error">
              <AlertCircle size={18} />
              <span>{verifyError}</span>
            </div>
          )}

          <form onSubmit={handleVerifySubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="bookingRef">
                Booking Reference
              </label>
              <input
                id="bookingRef"
                type="text"
                className="form-input"
                placeholder="e.g., CLN-A1B2C3D4"
                value={bookingRef}
                onChange={(e) => setBookingRef(e.target.value.toUpperCase())}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="verifyMobile">
                Registered 10-Digit Mobile Number
              </label>
              <input
                id="verifyMobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                className="form-input"
                placeholder="e.g., 9876543210"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              style={{ width: '100%' }}
              disabled={verifying}
            >
              {verifying ? 'Verifying...' : 'Open Live Tracking'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const { appointment, position } = verifiedData;

  return (
    <div className="container section" style={{ maxWidth: 820 }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: 'var(--primary)',
              fontWeight: 600,
              fontSize: '0.88rem',
              marginBottom: 6,
            }}
          >
            <ArrowLeft size={15} />
            Clinic Home
          </Link>
          <h1 style={{ fontSize: '1.65rem' }}>Live Turn Tracker</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Ref: <strong>{appointment.bookingReference}</strong> &bull;{' '}
            {appointment.sessionLabel} ({appointment.sessionTiming}) &bull;{' '}
            {formatReadableDate(appointment.appointmentDate)}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className={`badge ${socketConnected ? 'badge-completed' : 'badge-waiting'}`}>
            <Wifi size={13} />
            {socketConnected ? 'Live Connected' : 'Reconnecting...'}
          </span>
          <NotificationBell
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkRead={handleMarkRead}
            onMarkAllRead={handleMarkAllRead}
            browserPermission={browserPermission}
            browserSupported={browserSupported}
            onRequestBrowserPermission={requestBrowserPermission}
          />
        </div>
      </div>

      {/* Live Incoming Notification Toast */}
      {liveToast && (
        <div
          className={`alert ${
            liveToast.type === 'TURN_NOW'
              ? 'alert-success'
              : liveToast.type === 'CANCELLED'
              ? 'alert-error'
              : 'alert-info'
          }`}
          style={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Bell size={20} />
            <div>
              <strong>{liveToast.title}</strong>
              <div>{liveToast.message}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiveToast(null)}
            style={{ background: 'transparent', border: 'none', color: 'inherit' }}
            aria-label="Dismiss notification"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Browser Notification Permission Banner */}
      {browserSupported && browserPermission === 'default' && (
        <div className="alert alert-info" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={18} />
            <span>
              Enable browser notifications to get pop-up alerts while this tab stays open.
            </span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={requestBrowserPermission}>
            Enable Browser Alerts
          </button>
        </div>
      )}

      {/* Main Token Status Card */}
      <div className="card card-elevated" style={{ marginBottom: 24 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
            paddingBottom: 20,
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-light)', textTransform: 'uppercase', fontWeight: 700 }}>
              Your Token
            </div>
            <div className="token-number-hero">{appointment.formattedToken}</div>
            <div style={{ fontSize: '0.94rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Patient: <strong>{appointment.patientName}</strong>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <AppointmentStatusBadge status={position?.status || appointment.status} />
            <div style={{ fontSize: '0.82rem', color: 'var(--text-light)', marginTop: 8 }}>
              Currently Consulting:{' '}
              <strong>
                {position?.currentlyConsultingToken
                  ? `Token ${position.currentlyConsultingToken}`
                  : '---'}
              </strong>
            </div>
          </div>
        </div>

        <div className="grid-3" style={{ marginTop: 20 }}>
          <div className="queue-kpi">
            <div className="queue-kpi-label">Queue Position</div>
            <div className="queue-kpi-value">
              {position?.status === 'In Progress'
                ? 'Now'
                : position?.position
                ? `#${position.position}`
                : '---'}
            </div>
          </div>
          <div className="queue-kpi">
            <div className="queue-kpi-label">Est. Wait Time</div>
            <div className="queue-kpi-value">
              {position?.status === 'Waiting' ? `${position.estimatedWaitMinutes}m` : '0m'}
            </div>
          </div>
          <div className="queue-kpi">
            <div className="queue-kpi-label">Patients Waiting</div>
            <div className="queue-kpi-value">{position?.waitingTotalCount ?? 0}</div>
          </div>
        </div>

        {position?.status === 'In Progress' && (
          <div className="alert alert-success" style={{ marginTop: 18, marginBottom: 0 }}>
            <Activity size={19} />
            <strong>It&apos;s your turn! Please proceed to the doctor&apos;s cabin.</strong>
          </div>
        )}

        {position?.status === 'Completed' && (
          <div className="alert alert-success" style={{ marginTop: 18, marginBottom: 0 }}>
            <CheckCircle2 size={19} />
            <span>Your consultation is completed. Thank you for visiting!</span>
          </div>
        )}

        {position?.status === 'Cancelled' && (
          <div className="alert alert-error" style={{ marginTop: 18, marginBottom: 0 }}>
            <AlertCircle size={19} />
            <span>Your appointment has been cancelled.</span>
          </div>
        )}
      </div>

      {/* Notification History Card */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={19} color="var(--primary)" />
            <h2 style={{ fontSize: '1.15rem' }}>Notification History</h2>
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
            Keep this page open for instant turn alerts
          </span>
        </div>

        {notifications.length === 0 ? (
          <p style={{ color: 'var(--text-light)', fontSize: '0.9rem' }}>
            No turn notifications yet. You will be alerted automatically when your turn approaches.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.isRead) handleMarkRead(n.id);
                }}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border)',
                  background: n.isRead ? '#ffffff' : '#eff6ff',
                  cursor: n.isRead ? 'default' : 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{n.title}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 2 }}>
                    {n.message}
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--text-light)', whiteSpace: 'nowrap' }}>
                  <div>{formatTimeIST(n.createdAt)}</div>
                  {!n.isRead && (
                    <span className="badge badge-inprogress" style={{ marginTop: 4 }}>
                      New
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
