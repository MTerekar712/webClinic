import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Stethoscope, Menu, X, ShieldCheck } from 'lucide-react';

export default function Navbar({ settings }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const handleAnchorClick = (hash) => {
    setMenuOpen(false);
    if (location.pathname === '/') {
      const el = document.getElementById(hash);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
          <div className="brand-icon">
            <Stethoscope size={22} />
          </div>
          <div className="brand-text">
            <span className="brand-name">{settings?.clinicName || 'Clinic Token Care'}</span>
            <span className="brand-sub">{settings?.doctorName || 'Single Doctor Clinic'}</span>
          </div>
        </Link>

        <nav className={`nav-links ${menuOpen ? 'open' : ''}`}>
          <NavLink to="/" end className="nav-link" onClick={() => setMenuOpen(false)}>
            Home
          </NavLink>
          <a
            href="/#book-token"
            className="nav-link"
            onClick={(e) => {
              if (location.pathname === '/') {
                e.preventDefault();
                handleAnchorClick('book-token');
              } else {
                setMenuOpen(false);
              }
            }}
          >
            Book Token
          </a>
          <NavLink to="/queue" className="nav-link" onClick={() => setMenuOpen(false)}>
            Live Queue
          </NavLink>
          <NavLink to="/track" className="nav-link" onClick={() => setMenuOpen(false)}>
            Track Token
          </NavLink>
          <a
            href="/#check-token"
            className="nav-link"
            onClick={(e) => {
              if (location.pathname === '/') {
                e.preventDefault();
                handleAnchorClick('check-token');
              } else {
                setMenuOpen(false);
              }
            }}
          >
            Check Token
          </a>
          <Link to="/admin/login" className="btn btn-outline btn-sm" onClick={() => setMenuOpen(false)}>
            <ShieldCheck size={16} />
            Doctor Portal
          </Link>
        </nav>

        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Toggle navigation"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </header>
  );
}
