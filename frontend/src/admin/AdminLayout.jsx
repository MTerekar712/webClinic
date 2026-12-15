import { NavLink, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Settings,
  BarChart3,
  LogOut,
  Stethoscope,
  ExternalLink,
} from 'lucide-react';

export default function AdminLayout({ children, settings }) {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('clinic_admin_token');
    localStorage.removeItem('clinic_admin_user');
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px' }}>
            <Stethoscope size={24} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                {settings?.clinicName || 'Clinic Admin'}
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.78 }}>
                {settings?.doctorName || 'Doctor Portal'}
              </div>
            </div>
          </div>

          <nav className="admin-nav">
            <NavLink to="/admin/dashboard" className="admin-nav-link">
              <LayoutDashboard size={18} />
              Dashboard & Queue
            </NavLink>
            <NavLink to="/admin/settings" className="admin-nav-link">
              <Settings size={18} />
              Clinic Settings
            </NavLink>
            <NavLink to="/admin/reports" className="admin-nav-link">
              <BarChart3 size={18} />
              Reports & Analytics
            </NavLink>
          </nav>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 24 }}>
          <Link
            to="/queue"
            className="admin-nav-link"
            style={{ background: 'rgba(255,255,255,0.08)' }}
          >
            <ExternalLink size={17} />
            Public Live Queue
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="admin-nav-link"
            style={{
              background: 'rgba(220, 38, 38, 0.22)',
              border: 'none',
              width: '100%',
              textAlign: 'left',
            }}
          >
            <LogOut size={17} />
            Logout
          </button>
        </div>
      </aside>

      <main className="admin-main">{children}</main>
    </div>
  );
}
