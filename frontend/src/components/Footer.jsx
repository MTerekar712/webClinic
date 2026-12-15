import { Link } from 'react-router-dom';
import { MapPin, Phone, Clock, Stethoscope } from 'lucide-react';

export default function Footer({ settings }) {
  return (
    <footer id="contact" className="footer">
      <div className="container">
        <div className="grid-3">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Stethoscope size={22} color="#60a5fa" />
              <h3 style={{ margin: 0 }}>{settings?.clinicName || 'Arogya Care Clinic'}</h3>
            </div>
            <p style={{ fontSize: '0.9rem', color: '#94a3b8' }}>
              {settings?.doctorName} — {settings?.specialization}
            </p>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: 6 }}>
              {settings?.qualification}
            </p>
          </div>

          <div>
            <h4>Clinic Location & Contact</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.9rem' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <MapPin size={17} color="#60a5fa" style={{ flexShrink: 0, marginTop: 3 }} />
                <span>{settings?.address || 'Loading address...'}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Phone size={17} color="#60a5fa" />
                <span>{settings?.contactNumber || '---'}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Clock size={17} color="#60a5fa" />
                <span>
                  {settings?.openingTime || '09:00'} – {settings?.closingTime || '20:00'} IST
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4>Quick Links</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.9rem' }}>
              <Link to="/">Home & Book Token</Link>
              <Link to="/queue">Live Patient Queue</Link>
              <Link to="/admin/login">Doctor / Admin Login</Link>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            &copy; {new Date().getFullYear()} {settings?.clinicName || 'Clinic Token System'}. All
            rights reserved.
          </span>
          <span>Powered by Real-Time Socket.IO Queue &amp; Live Turn Alerts</span>
        </div>
      </div>
    </footer>
  );
}
