import { useEffect, useState, useCallback } from 'react';
import { Download, BarChart3, AlertCircle } from 'lucide-react';
import { adminApi } from '../services/api';
import { getTodayIST } from '../utils/dateUtils';

export default function AdminReportsPage() {
  const today = getTodayIST();
  const [range, setRange] = useState('daily');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { range };
      if (range === 'custom') {
        params.startDate = startDate;
        params.endDate = endDate;
      }
      const res = await adminApi.getReports(params);
      setReport(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, [range, startDate, endDate]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportCsv = async () => {
    try {
      const params = { range };
      if (range === 'custom') {
        params.startDate = startDate;
        params.endDate = endDate;
      }
      const res = await adminApi.downloadReportsCsv(params);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `clinic-report-${range}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Failed to export CSV.');
    }
  };

  const summary = report?.summary || {};
  const breakdown = report?.dailyBreakdown || [];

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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BarChart3 size={24} color="var(--primary)" />
            <h1 style={{ fontSize: '1.65rem' }}>Reports & Analytics</h1>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            {summary.fromDate ? `${summary.fromDate} to ${summary.toDate}` : 'Appointment metrics'}
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={handleExportCsv}>
          <Download size={16} />
          Export CSV
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Range Selector */}
      <div className="card" style={{ marginBottom: 22, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        {['daily', 'weekly', 'monthly', 'custom'].map((r) => (
          <button
            key={r}
            type="button"
            className={`btn btn-sm ${range === r ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setRange(r)}
            style={{ textTransform: 'capitalize' }}
          >
            {r}
          </button>
        ))}

        {range === 'custom' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="date"
              className="form-input"
              style={{ width: 'auto' }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <span>to</span>
            <input
              type="date"
              className="form-input"
              style={{ width: 'auto' }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* Summary KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
          gap: 14,
          marginBottom: 24,
        }}
      >
        <div className="queue-kpi">
          <div className="queue-kpi-label">Total Appointments</div>
          <div className="queue-kpi-value">{summary.totalAppointments ?? 0}</div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Unique Patients</div>
          <div className="queue-kpi-value">{summary.uniquePatients ?? 0}</div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Completed</div>
          <div className="queue-kpi-value" style={{ color: 'var(--success)' }}>
            {summary.completed ?? 0}
          </div>
        </div>
        <div className="queue-kpi">
          <div className="queue-kpi-label">Cancelled</div>
          <div className="queue-kpi-value" style={{ color: 'var(--danger)' }}>
            {summary.cancelled ?? 0}
          </div>
        </div>
      </div>

      {/* Daily Breakdown Table */}
      <div className="card">
        <h2 style={{ fontSize: '1.18rem', marginBottom: 14 }}>Date-Wise Breakdown</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Total</th>
                <th>Morning</th>
                <th>Evening</th>
                <th>Completed</th>
                <th>Cancelled</th>
                <th>Waiting</th>
                <th>In Progress</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 24 }}>
                    Loading report...
                  </td>
                </tr>
              ) : breakdown.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: 'var(--text-light)' }}>
                    No appointments found for this period.
                  </td>
                </tr>
              ) : (
                breakdown.map((row) => (
                  <tr key={row.date}>
                    <td>
                      <strong>{row.date}</strong>
                    </td>
                    <td>{row.total}</td>
                    <td>{row.morningTotal ?? 0}</td>
                    <td>{row.eveningTotal ?? 0}</td>
                    <td style={{ color: 'var(--success)', fontWeight: 600 }}>{row.completed}</td>
                    <td style={{ color: 'var(--danger)', fontWeight: 600 }}>{row.cancelled}</td>
                    <td>{row.waiting}</td>
                    <td>{row.inProgress}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
