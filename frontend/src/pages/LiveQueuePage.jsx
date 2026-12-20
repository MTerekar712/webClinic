import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Activity,
  RefreshCw,
  Search,
  Clock,
  Users,
  CheckCircle2,
  AlertCircle,
  Wifi,
  Sun,
  Moon,
} from 'lucide-react';
import { useLiveQueue } from '../hooks/useLiveQueue';
import { queueApi } from '../services/api';
import { AppointmentStatusBadge } from '../components/StatusBadge';
import { getTodayIST, formatReadableDate, formatTimeIST } from '../utils/dateUtils';

export default function LiveQueuePage() {
  const [searchParams] = useSearchParams();
  const initialDate = searchParams.get('date') || getTodayIST();
  const initialSession = searchParams.get('session') === 'evening' ? 'evening' : 'morning';
  const initialToken = searchParams.get('token') || '';

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [selectedSession, setSelectedSession] = useState(initialSession);
  const { queue, loading, error, connectionMode, refresh } = useLiveQueue(
    selectedDate,
    selectedSession
  );

  const [lookupMode, setLookupMode] = useState(initialToken ? 'token' : 'mobile');
  const [mobileInput, setMobileInput] = useState('');
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [myPosition, setMyPosition] = useState(null);
  const [posLoading, setPosLoading] = useState(false);
  const [posError, setPosError] = useState('');

  const fetchMyPosition = useCallback(
    async (opts = {}) => {
      const m = opts.mobile ?? mobileInput.trim();
      const t = opts.tokenNumber ?? tokenInput.trim();
      if (!m && !t) return;

      setPosLoading(true);
      setPosError('');
      try {
        const params = { date: selectedDate, session: selectedSession };
        if (lookupMode === 'mobile' && m) params.mobile = m;
        else if (t) params.tokenNumber = t;

        const res = await queueApi.getMyPosition(params);
        setMyPosition(res.data);
      } catch (err) {
        setMyPosition(null);
        setPosError(err.response?.data?.message || 'Token not found for this date and session.');
      } finally {
        setPosLoading(false);
      }
    },
    [lookupMode, mobileInput, tokenInput, selectedDate, selectedSession]
  );

  useEffect(() => {
    if (initialToken && tokenInput) {
      fetchMyPosition({ tokenNumber: tokenInput });
    }
  }, [queue?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    if (lookupMode === 'mobile' && !/^[6-9]\d{9}$/.test(mobileInput.trim())) {
      setPosError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (lookupMode === 'token' && !/^[MEme]?\d+$/.test(tokenInput.trim())) {
      setPosError('Please enter a valid token number (e.g. M001, E001, or 1).');
      return;
    }
    fetchMyPosition();
  };

  return (
    <div className="container section">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 18,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Activity size={26} color="var(--primary)" />
            <h1 style={{ fontSize: '1.8rem' }}>Live Clinic Queue</h1>
          </div>
          <p style={{ color: 'var(--text-muted)', marginTop: 4 }}>
            {queue?.doctorName || 'Dr. Sanjay Tayade'} &bull;{' '}
            {queue?.sessionLabel || 'Session'} ({queue?.sessionTiming || ''}) &bull;{' '}
            {formatReadableDate(selectedDate)}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input
            type="date"
            className="form-input"
            style={{ width: 'auto' }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Queue date"
          />
          <span
            className={`badge ${
              connectionMode === 'realtime' ? 'badge-completed' : 'badge-waiting'
            }`}
          >
            <Wifi size={13} />
            {connectionMode === 'realtime' ? 'Real-Time Connected' : 'Fallback Polling (10s)'}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={refresh}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {/* Session Tabs */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 22, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn ${selectedSession === 'morning' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => {
            setSelectedSession('morning');
            setMyPosition(null);
            setPosError('');
          }}
        >
          <Sun size={17} />
          Morning Session (11:00 AM – 2:30 PM)
        </button>
        <button
          type="button"
          className={`btn ${selectedSession === 'evening' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => {
            setSelectedSession('evening');
            setMyPosition(null);
            setPosError('');
          }}
        >
          <Moon size={17} />
          Evening Session (6:30 PM – 10:30 PM)
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Top Queue KPIs */}
      <div className="grid-4" style={{ marginBottom: 28 }}>
        <div className="queue-kpi queue-kpi-primary">
          <div className="queue-kpi-label">Currently Consulting</div>
          <div className="queue-kpi-value">
            {queue?.currentlyConsulting ? queue.currentlyConsulting.formattedToken : 'None'}
          </div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>
            {queue?.currentlyConsulting
              ? `Patient: ${queue.currentlyConsulting.patientFirstName}`
              : 'Waiting for doctor'}
          </div>
        </div>

        <div className="queue-kpi">
          <div className="queue-kpi-label">Next Token</div>
          <div className="queue-kpi-value">
            {queue?.nextToken ? queue.nextToken.formattedToken : '---'}
          </div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Be ready near consultation room
          </div>
        </div>

        <div className="queue-kpi">
          <div className="queue-kpi-label">Patients Waiting</div>
          <div className="queue-kpi-value">{loading ? '...' : queue?.waitingCount ?? 0}</div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Available: {queue?.availableTokens ?? 0} / {queue?.capacity ?? 0}
          </div>
        </div>

        <div className="queue-kpi">
          <div className="queue-kpi-label">Completed Tokens</div>
          <div className="queue-kpi-value" style={{ color: 'var(--success)' }}>
            {loading ? '...' : queue?.completedCount ?? 0}
          </div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 4 }}>
            {queue?.updatedAt ? `Updated ${formatTimeIST(queue.updatedAt)}` : ''}
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Patient's Own Token Tracker */}
        <div className="card card-elevated">
          <h2 style={{ fontSize: '1.25rem', marginBottom: 6 }}>Track Your Token Position</h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: 16 }}>
            Check your live queue position in the{' '}
            <strong>{selectedSession === 'morning' ? 'Morning' : 'Evening'} Session</strong>.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            <button
              type="button"
              className={`btn btn-sm ${lookupMode === 'mobile' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setLookupMode('mobile')}
            >
              By Mobile Number
            </button>
            <button
              type="button"
              className={`btn btn-sm ${lookupMode === 'token' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setLookupMode('token')}
            >
              By Token Number
            </button>
          </div>

          <form onSubmit={handleTrackSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {lookupMode === 'mobile' ? (
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                className="form-input"
                style={{ flex: '1 1 200px' }}
                placeholder="Enter 10-digit mobile number"
                value={mobileInput}
                onChange={(e) => setMobileInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
              />
            ) : (
              <input
                type="text"
                className="form-input"
                style={{ flex: '1 1 200px' }}
                placeholder="e.g. M005 or E003"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                required
              />
            )}
            <button type="submit" className="btn btn-primary" disabled={posLoading}>
              <Search size={16} />
              {posLoading ? 'Checking...' : 'Track'}
            </button>
          </form>

          {posError && (
            <div className="alert alert-error" style={{ marginTop: 14, marginBottom: 0 }}>
              <AlertCircle size={17} />
              <span>{posError}</span>
            </div>
          )}

          {myPosition && (
            <div
              style={{
                marginTop: 20,
                padding: 20,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg)',
                border: '1px solid var(--primary)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                    {myPosition.sessionLabel}
                  </div>
                  <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--primary)' }}>
                    Token {myPosition.formattedToken}
                  </div>
                </div>
                <AppointmentStatusBadge status={myPosition.status} />
              </div>

              {myPosition.status === 'Waiting' && (
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="card" style={{ padding: 12 }}>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                      Your Position
                    </div>
                    <strong style={{ fontSize: '1.25rem' }}>#{myPosition.position}</strong>
                  </div>
                  <div className="card" style={{ padding: 12 }}>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                      Est. Waiting Time
                    </div>
                    <strong style={{ fontSize: '1.25rem' }}>
                      {myPosition.estimatedWaitMinutes} mins
                    </strong>
                  </div>
                </div>
              )}

              {myPosition.status === 'In Progress' && (
                <div className="alert alert-info" style={{ marginBottom: 0 }}>
                  <Clock size={18} />
                  <span>
                    It&apos;s your turn! Please proceed to the doctor&apos;s cabin.
                  </span>
                </div>
              )}

              {myPosition.status === 'Completed' && (
                <div className="alert alert-success" style={{ marginBottom: 0 }}>
                  <CheckCircle2 size={18} />
                  <span>Your consultation has been completed. Thank you for visiting!</span>
                </div>
              )}

              {myPosition.status === 'Cancelled' && (
                <div className="alert alert-error" style={{ marginBottom: 0 }}>
                  <AlertCircle size={18} />
                  <span>
                    This token was cancelled.{' '}
                    <Link to="/#book-token" style={{ textDecoration: 'underline', fontWeight: 600 }}>
                      Book a new token
                    </Link>
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Anonymized Waiting & Completed Token Board */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Users size={20} color="var(--primary)" />
            <h2 style={{ fontSize: '1.25rem' }}>
              {selectedSession === 'morning' ? 'Morning' : 'Evening'} Waiting Queue Board
            </h2>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 14 }}>
            Only token numbers are displayed to protect patient privacy.
          </p>

          {queue?.waitingTokens?.length > 0 ? (
            <div className="token-chip-grid">
              {queue.waitingTokens.map((item) => (
                <div key={item.tokenNumber} className="token-chip">
                  {item.formattedToken}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-light)', fontSize: '0.9rem' }}>
              No patients currently waiting in this session.
            </p>
          )}

          <h3 style={{ fontSize: '1rem', marginTop: 24, marginBottom: 6 }}>Completed Tokens</h3>
          {queue?.completedTokens?.length > 0 ? (
            <div className="token-chip-grid">
              {queue.completedTokens.map((item) => (
                <div key={item.tokenNumber} className="token-chip token-chip-completed">
                  {item.formattedToken}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-light)', fontSize: '0.9rem' }}>
              No completed consultations yet for this session.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
