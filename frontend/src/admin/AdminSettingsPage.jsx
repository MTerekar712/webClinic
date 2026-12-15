import { useEffect, useState } from 'react';
import { Save, AlertCircle, CheckCircle2 } from 'lucide-react';
import { settingsApi } from '../services/api';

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
        openingTime: form.openingTime,
        closingTime: form.closingTime,
        workingDays: form.workingDays,
        dailyTokenLimit: Number(form.dailyTokenLimit),
        averageConsultationTime: Number(form.averageConsultationTime),
        bookingEnabled: Boolean(form.bookingEnabled),
        futureBookingEnabled: Boolean(form.futureBookingEnabled),
      });
      setForm(res.data);
      if (onSettingsSaved) onSettingsSaved(res.data);
      setFeedback({ type: 'success', text: 'Clinic settings saved successfully.' });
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
      <h1 style={{ fontSize: '1.65rem', marginBottom: 6 }}>Daily Clinic Settings</h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: 22 }}>
        Configure doctor profile, clinic timings, working days, daily token limits, and booking
        toggles.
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
            <label className="form-label">Opening Time</label>
            <input
              type="time"
              className="form-input"
              value={form.openingTime}
              onChange={(e) => setForm({ ...form, openingTime: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Closing Time</label>
            <input
              type="time"
              className="form-input"
              value={form.closingTime}
              onChange={(e) => setForm({ ...form, closingTime: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Daily Token Limit</label>
            <input
              type="number"
              min={1}
              max={500}
              className="form-input"
              value={form.dailyTokenLimit}
              onChange={(e) => setForm({ ...form, dailyTokenLimit: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Average Consultation Time (minutes)</label>
            <input
              type="number"
              min={1}
              max={120}
              className="form-input"
              value={form.averageConsultationTime}
              onChange={(e) => setForm({ ...form, averageConsultationTime: e.target.value })}
              required
            />
          </div>
        </div>

        <div className="form-group" style={{ marginTop: 8 }}>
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
    </div>
  );
}
