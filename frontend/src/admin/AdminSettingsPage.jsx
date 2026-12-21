import { useEffect, useState } from 'react';
import { Save, AlertCircle, CheckCircle2, Info, Lock } from 'lucide-react';
import { settingsApi, adminApi } from '../services/api';

const ALL_WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export default function AdminSettingsPage({ onSettingsSaved }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    settingsApi
      .getPublic()
      .then((res) => setForm(res.data))
      .catch(() => setFeedback({ type: 'error', text: 'Failed to load settings.' }));
  }, []);

  const toggleDay = (day) => {
    setForm((prev) => {
      const exists = prev.workingDays.includes(day);
      const updated = exists
        ? prev.workingDays.filter((d) => d !== day)
        : [...prev.workingDays, day];
      return { ...prev, workingDays: updated };
    });
  };

  const avgDuration = Math.max(1, Number(form?.averageConsultationTime) || 10);
  const autoMorningCap = Math.floor(210 / avgDuration);
  const autoEveningCap = Math.floor(240 / avgDuration);

  const handleAutoFillCapacities = () => {
    setForm((prev) => ({
      ...prev,
      morningTokenLimit: autoMorningCap,
      eveningTokenLimit: autoEveningCap,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    if (!form.workingDays.length) {
      setFeedback({ type: 'error', text: 'Select at least one working day.' });
      return;
    }

    setSaving(true);
    try {
      const res = await settingsApi.updateAdmin({
        clinicName: form.clinicName,
        doctorName: form.doctorName,
        specialization: form.specialization,
        qualification: form.qualification,
        address: form.address,
        contactNumber: form.contactNumber,
        googleMapsUrl: form.googleMapsUrl,
        workingDays: form.workingDays,
        averageConsultationTime: Number(form.averageConsultationTime),
        morningTokenLimit: Number(form.morningTokenLimit),
        eveningTokenLimit: Number(form.eveningTokenLimit),
        bookingEnabled: Boolean(form.bookingEnabled),
        futureBookingEnabled: Boolean(form.futureBookingEnabled),
      });
      setForm(res.data);
      if (onSettingsSaved) onSettingsSaved(res.data);
      setFeedback({ type: 'success', text: 'Clinic settings and custom token limits saved.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <p>Loading clinic settings...</p>;
  }

  return (
    <div style={{ maxWidth: 880 }}>
      <h1 style={{ fontSize: '1.65rem', marginBottom: 6 }}>Clinic &amp; Session Capacity Settings</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: 22 }}>
        Configure doctor profile, working days, and average consultation duration. Morning and
        Evening capacities are calculated automatically.
      </p>

      {feedback.text && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          {feedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card">
        <div className="grid-2" style={{ gap: 16 }}>
          <div className="form-group">
            <label className="form-label">Clinic Name</label>
            <input
              type="text"
              className="form-input"
              value={form.clinicName}
              onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Doctor Name</label>
            <input
              type="text"
              className="form-input"
              value={form.doctorName}
              onChange={(e) => setForm({ ...form, doctorName: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Specialization</label>
            <input
              type="text"
              className="form-input"
              value={form.specialization}
              onChange={(e) => setForm({ ...form, specialization: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Qualification</label>
            <input
              type="text"
              className="form-input"
              value={form.qualification}
              onChange={(e) => setForm({ ...form, qualification: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Contact Number</label>
            <input
              type="text"
              className="form-input"
              value={form.contactNumber}
              onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Clinic Address</label>
            <input
              type="text"
              className="form-input"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Average Consultation Duration (minutes)</label>
            <input
              type="number"
              min={1}
              max={120}
              className="form-input"
              value={form.averageConsultationTime}
              onChange={(e) => setForm({ ...form, averageConsultationTime: e.target.value })}
              required
            />
            <span className="form-hint">
              Changing this recalculates future capacity without invalidating existing bookings.
            </span>
          </div>

          <div className="form-group">
            <label className="form-label">Google Maps Link</label>
            <input
              type="url"
              className="form-input"
              value={form.googleMapsUrl || ''}
              onChange={(e) => setForm({ ...form, googleMapsUrl: e.target.value })}
            />
          </div>
        </div>

        {/* Customizable Morning & Evening Token Limits */}
        <div
          style={{
            marginTop: 8,
            padding: 16,
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--secondary)' }}>
              <Info size={18} />
              <span>Customizable Session Token Limits (Asia/Kolkata)</span>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleAutoFillCapacities}
            >
              Auto-fill from Duration ({autoMorningCap} / {autoEveningCap})
            </button>
          </div>

          <div className="grid-2" style={{ gap: 16 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Morning Available Tokens (11:00 AM – 2:30 PM)</label>
              <input
                type="number"
                min={1}
                max={500}
                className="form-input"
                value={form.morningTokenLimit ?? autoMorningCap}
                onChange={(e) => setForm({ ...form, morningTokenLimit: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Evening Available Tokens (6:30 PM – 10:30 PM)</label>
              <input
                type="number"
                min={1}
                max={500}
                className="form-input"
                value={form.eveningTokenLimit ?? autoEveningCap}
                onChange={(e) => setForm({ ...form, eveningTokenLimit: e.target.value })}
                required
              />
            </div>
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 14 }}>
          <label className="form-label">Working Days</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {ALL_WEEKDAYS.map((day) => {
              const active = form.workingDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => toggleDay(day)}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 24,
            marginTop: 18,
            padding: 16,
            background: 'var(--bg)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.bookingEnabled}
              onChange={(e) => setForm({ ...form, bookingEnabled: e.target.checked })}
            />
            <strong>Enable Online Bookings</strong>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.futureBookingEnabled}
              onChange={(e) => setForm({ ...form, futureBookingEnabled: e.target.checked })}
            />
            <strong>Enable Future Date Bookings</strong>
          </label>
        </div>

        <div style={{ marginTop: 22 }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={17} />
            {saving ? 'Saving Settings...' : 'Save Clinic Settings'}
          </button>
        </div>
      </form>

      {/* Change Admin Password Section */}
      <div className="card" style={{ marginTop: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Lock size={19} color="var(--primary)" />
          <h2 style={{ fontSize: '1.2rem' }}>Change Admin Password</h2>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: 16 }}>
          Update your login password securely. Passwords are always hashed with bcrypt.
        </p>

        {pwFeedback.text && (
          <div className={`alert ${pwFeedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
            {pwFeedback.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{pwFeedback.text}</span>
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPwFeedback({ type: '', text: '' });
            if (pwForm.newPassword.length < 6) {
              setPwFeedback({ type: 'error', text: 'New password must be at least 6 characters.' });
              return;
            }
            if (pwForm.newPassword !== pwForm.confirmPassword) {
              setPwFeedback({ type: 'error', text: 'New passwords do not match.' });
              return;
            }
            setPwSaving(true);
            try {
              const res = await adminApi.changePassword({
                currentPassword: pwForm.currentPassword,
                newPassword: pwForm.newPassword,
              });
              setPwFeedback({ type: 'success', text: res.message });
              setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            } catch (err) {
              setPwFeedback({
                type: 'error',
                text: err.response?.data?.message || 'Failed to update password.',
              });
            } finally {
              setPwSaving(false);
            }
          }}
        >
          <div className="grid-3" style={{ gap: 14 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Current Password</label>
              <input
                type="password"
                className="form-input"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">New Password</label>
              <input
                type="password"
                className="form-input"
                minLength={6}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Confirm New Password</label>
              <input
                type="password"
                className="form-input"
                minLength={6}
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                required
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <button type="submit" className="btn btn-outline" disabled={pwSaving}>
              <Lock size={16} />
              {pwSaving ? 'Updating Password...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
