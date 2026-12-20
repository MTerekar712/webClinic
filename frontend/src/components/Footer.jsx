import { Link } from 'react-router-dom';
import { MapPin, Phone, Clock, Stethoscope, Navigation } from 'lucide-react';

const DEFAULT_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Dr.+Sanjay+Tayade+Clinic,+Shop+No.+01,+Chitrakut+Co-Operative+Housing+Society,+Near+Shiv+Sena+Shaka+166,+GTB+Nagar,+Mumbai,+Maharashtra';

export default function Footer({ settings }) {
  const mapsUrl = settings?.googleMapsUrl || DEFAULT_MAPS_URL;

  return (
    <footer id="contact" className="footer">
      <div className="container">
        <div className="grid-3">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Stethoscope size={22} color="#60a5fa" />
              <h3 style={{ margin: 0 }}>{settings?.clinicName || 'Dr. Sanjay Tayade Clinic'}</h3>
            </div>
            <p style={{ fontSize: '0.9rem', color: '#94a3b8' }}>
              {settings?.doctorName || 'Dr. Sanjay Tayade'} —{' '}
              {settings?.specialization || 'General Physician & Family Medicine'}
            </p>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: 6 }}>
              {settings?.qualification || 'MBBS'}
            </p>
          </div>

          <div>
            <h4>Clinic Location &amp; Timings (IST)</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.9rem' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <MapPin size={17} color="#60a5fa" style={{ flexShrink: 0, marginTop: 3 }} />
                <span>
                  {settings?.address ||
                    'Shop No. 01, Chitrakut Co-Operative Housing Society, Near Shiv Sena Shaka - 166, GTB Nagar, Mumbai, Maharashtra'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Phone size={17} color="#60a5fa" />
                <span>{settings?.contactNumber || '+91 98920 52395'}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <Clock size={17} color="#60a5fa" style={{ flexShrink: 0, marginTop: 3 }} />
                <div>
                  <div>Morning: 11:00 AM – 2:30 PM</div>
                  <div>Evening: 6:30 PM – 10:30 PM</div>
                </div>
              </div>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#60a5fa',
                  fontWeight: 600,
                }}
              >
                <Navigation size={15} />
                Get Directions on Google Maps
              </a>
            </div>
          </div>

          <div>
            <h4>Quick Links</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.9rem' }}>
              <Link to="/">Home &amp; Book Token</Link>
              <Link to="/queue">Live Patient Queue</Link>
              <Link to="/track">Track My Token</Link>
              <Link to="/admin/login">Doctor / Admin Login</Link>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            &copy; {new Date().getFullYear()} {settings?.clinicName || 'Dr. Sanjay Tayade Clinic'}.
            All rights reserved.
          </span>
          <span>Powered by Real-Time Socket.IO Queue &amp; Live Turn Alerts</span>
        </div>
      </div>
    </footer>
  );
}
