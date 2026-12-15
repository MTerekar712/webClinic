import { useState, useRef, useEffect } from 'react';
import { Bell, BellRing, CheckCheck, Info } from 'lucide-react';
import { formatTimeIST } from '../utils/dateUtils';

export default function NotificationBell({
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
  browserPermission,
  browserSupported,
  onRequestBrowserPermission,
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getBadgeColor = (type) => {
    if (type === 'TURN_NOW') return 'var(--success)';
    if (type === 'CANCELLED') return 'var(--danger)';
    if (type === 'AHEAD_1' || type === 'AHEAD_3' || type === 'AHEAD_5' || type === 'TWO_AHEAD') {
      return 'var(--warning)';
    }
    return 'var(--primary)';
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="btn btn-outline"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open notifications"
        style={{ position: 'relative', padding: '9px 14px' }}
      >
        {unreadCount > 0 ? <BellRing size={19} /> : <Bell size={19} />}
        <span>Alerts</span>
        {unreadCount > 0 && (
          <span
            style={{
              background: 'var(--danger)',
              color: '#fff',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700,
              minWidth: 20,
              height: 20,
              padding: '0 6px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="card card-elevated"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 'min(360px, 90vw)',
            padding: 0,
            zIndex: 150,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '14px 16px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f8fafc',
            }}
          >
            <strong style={{ fontSize: '0.95rem' }}>
              Turn Notifications ({unreadCount} unread)
            </strong>
            {unreadCount > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onMarkAllRead}
                style={{ padding: '4px 8px', fontSize: '0.78rem' }}
              >
                <CheckCheck size={14} />
                Mark all read
              </button>
            )}
          </div>

          {browserSupported && (
            <div
              style={{
                padding: '10px 16px',
                borderBottom: '1px solid var(--border)',
                background: 'var(--bg)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.8rem',
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>
                {browserPermission === 'granted'
                  ? 'Browser alerts enabled'
                  : browserPermission === 'denied'
                  ? 'Browser alerts blocked in settings'
                  : 'Get browser pop-up alerts'}
              </span>
              {browserPermission === 'default' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={onRequestBrowserPermission}
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                >
                  Enable
                </button>
              )}
            </div>
          )}

          <div style={{ maxHeight: 320, overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-light)', fontSize: '0.88rem' }}>
                No notifications yet. Keep this page open to receive instant turn updates.
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!item.isRead && onMarkRead) onMarkRead(item.id);
                  }}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border)',
                    background: item.isRead ? '#ffffff' : '#eff6ff',
                    cursor: item.isRead ? 'default' : 'pointer',
                    display: 'flex',
                    gap: 10,
                    alignItems: 'flex-start',
                  }}
                >
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      background: getBadgeColor(item.type),
                      marginTop: 6,
                      flexShrink: 0,
                      opacity: item.isRead ? 0.35 : 1,
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: item.isRead ? 600 : 700, fontSize: '0.88rem' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {item.message}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-light)', marginTop: 4 }}>
                      {formatTimeIST(item.createdAt)}
                      {!item.isRead && ' • Unread'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div
            style={{
              padding: '8px 14px',
              background: '#f8fafc',
              borderTop: '1px solid var(--border)',
              fontSize: '0.75rem',
              color: 'var(--text-light)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Info size={13} style={{ flexShrink: 0 }} />
            <span>Keep this tracking page open to receive live alerts.</span>
          </div>
        </div>
      )}
    </div>
  );
}
