import { useEffect, useState } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import {
  CheckCircle2,
  Printer,
  Download,
  Activity,
  MapPin,
  Calendar,
  Phone,
  User,
  Bell,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { appointmentApi } from '../services/api';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { formatReadableDate, formatTimeIST } from '../utils/dateUtils';

export default function ConfirmationPage({ settings }) {
  const { id } = useParams();
  const location = useLocation();
  const [appointment, setAppointment] = useState(location.state?.appointment || null);
  const [loading, setLoading] = useState(!location.state?.appointment);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await appointmentApi.getById(id);
        if (active) {
          setAppointment(res.data);
          setError('');
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Unable to load booking confirmation.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!appointment) return;
    const clinicInfo = appointment.clinic || settings || {};
    const content = [
      '==========================================',
      `   ${clinicInfo.clinicName || 'CLINIC TOKEN CONFIRMATION'}`,
      '==========================================',
      `Token Number     : ${appointment.formattedToken}`,
      `Patient Name     : ${appointment.patientName}`,
      `Mobile Number    : ${appointment.mobile}`,
      `Appointment Date : ${formatReadableDate(appointment.appointmentDate)}`,
      `Booking Status   : ${appointment.status}`,
      `Booking Ref      : ${appointment.bookingReference || ''}`,
      `Booked At        : ${formatTimeIST(appointment.bookingTime)}`,
      '------------------------------------------',
      `Doctor           : ${clinicInfo.doctorName || ''}`,
      `Clinic Address   : ${clinicInfo.address || ''}`,
      `Opening Time     : ${clinicInfo.openingTime || '09:00'}`,
      `Contact          : ${clinicInfo.contactNumber || ''}`,
      '==========================================',
      'Please arrive at the clinic on time.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Token-${appointment.formattedToken}-${appointment.appointmentDate}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="container section" style={{ textAlign: 'center' }}>
        <p>Loading your token confirmation...</p>
      </div>
    );
  }

  if (error || !appointment) {
    return (
      <div className="container section" style={{ maxWidth: 600 }}>
        <div className="alert alert-error">
          <AlertCircle size={20} />
          <span>{error || 'Appointment not found.'}</span>
        </div>
        <Link to="/" className="btn btn-primary">
          <ArrowLeft size={17} />
          Back to Home
        </Link>
      </div>
    );
  }

  const clinicInfo = appointment.clinic || settings || {};

  return (
    <div className="container section" style={{ maxWidth: 720 }}>
      <div className="no-print" style={{ marginBottom: 18 }}>
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--primary)', fontWeight: 600 }}>
          <ArrowLeft size={16} />
          Back to Clinic Home
        </Link>
      </div>

      <div className="card card-elevated" style={{ padding: 32 }}>
        <div style={{ textAlign: 'center', paddingBottom: 24, borderBottom: '1px solid var(--border)' }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'var(--success-bg)',
              color: 'var(--success)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}
          >
            <CheckCircle2 size={30} />
          </div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: 6 }}>Appointment Token Confirmed</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.94rem' }}>
            {clinicInfo.clinicName} &bull; {clinicInfo.doctorName}
          </p>

          <div
            style={{
              marginTop: 20,
              padding: '18px 24px',
              background: 'var(--bg)',
              borderRadius: 'var(--radius-md)',
              border: '1px dashed var(--primary)',
              display: 'inline-block',
              minWidth: 220,
            }}
          >
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-light)' }}>
              Your Token Number
            </div>
            <div className="token-number-hero">{appointment.formattedToken}</div>
            {appointment.bookingReference && (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 6 }}>
                Booking Ref: <strong>{appointment.bookingReference}</strong>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
            <AppointmentStatusBadge status={appointment.status} />
          </div>
        </div>

        <div className="grid-2" style={{ marginTop: 24, gap: 18 }}>
          <div className="info-row">
            <User size={18} />
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>Patient Name</div>
              <strong>{appointment.patientName}</strong>
            </div>
          </div>

          <div className="info-row">
            <Phone size={18} />
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>Mobile Number</div>
              <strong>{appointment.mobile}</strong>
            </div>
          </div>

          <div className="info-row">
            <Calendar size={18} />
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>Appointment Date</div>
              <strong>{formatReadableDate(appointment.appointmentDate)}</strong>
            </div>
          </div>

          <div className="info-row">
            <Bell size={18} />
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>Live Turn Alerts</div>
              <strong>In-Website Real-Time Notifications</strong>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                Keep the tracking page open to receive instant turn alerts.
              </div>
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 22,
            padding: 16,
            background: 'var(--bg)',
            borderRadius: 'var(--radius-sm)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
          }}
        >
          <MapPin size={19} color="var(--primary)" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: '0.9rem' }}>
            <strong>Clinic Location:</strong> {clinicInfo.address}
            <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
              Opening Time: {clinicInfo.openingTime || '09:00'} IST &bull; Contact:{' '}
              {clinicInfo.contactNumber}
            </div>
          </div>
        </div>

        <div
          className="no-print"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            marginTop: 26,
            justifyContent: 'center',
          }}
        >
          <Link
            to={
              appointment.bookingReference
                ? `/track/${appointment.bookingReference}`
                : `/queue?token=${appointment.tokenNumber}&date=${appointment.appointmentDate}`
            }
            state={{ appointment }}
            className="btn btn-primary"
          >
            <Activity size={17} />
            Track My Token & Live Alerts
          </Link>
          <button type="button" className="btn btn-outline" onClick={handlePrint}>
            <Printer size={17} />
            Print Token
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleDownload}>
            <Download size={17} />
            Download Confirmation
          </button>
        </div>
      </div>
    </div>
  );
}
