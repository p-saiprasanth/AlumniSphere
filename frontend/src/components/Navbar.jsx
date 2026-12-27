import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Bell,
  Menu,
  X,
  LogOut,
  User,
  LayoutDashboard,
  Search,
  Users,
  Handshake,
  MessageSquare,
  Briefcase,
  Shield,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../context/contexts';
import { useNotifications } from '../context/contexts';

const navLinks = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/discover', icon: Search, label: 'Alumni directory' },
  { to: '/connections', icon: Users, label: 'Connections' },
  { to: '/messages', icon: MessageSquare, label: 'Messages' },
  { to: '/mentorship', icon: Handshake, label: 'Mentorship' },
  { to: '/opportunities', icon: Briefcase, label: 'Opportunities' },
  { to: '/notifications', icon: Bell, label: 'Notifications' },
  { to: '/profile', icon: User, label: 'Profile' },
];

/**
 * Mobile top header bar (< 1024px) styled with the Stitch warm-beige header token.
 * Desktop navigation lives in Sidebar.jsx (256px persistent rail).
 */
export default function Navbar() {
  const { user, logout } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await markAllAsRead();
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    }
  };

  const handleLogout = () => {
    setMobileMenu(false);
    logout();
    navigate('/login');
  };

  return (
    <header className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-beige border-b border-outline-variant">
      <div className="px-4 h-14 flex items-center justify-between">
        {/* Brand */}
        <Link
          to="/dashboard"
          onClick={() => {
            setMobileMenu(false);
            setShowNotifications(false);
          }}
          className="flex items-center gap-2.5"
        >
          <div className="w-8 h-8 rounded-lg bg-sage-dark flex items-center justify-center shrink-0">
            <GraduationCap size={18} className="text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-semibold text-base text-charcoal tracking-tight">
            AlumniSphere
          </span>
        </Link>

        {/* Actions */}
        <div className="flex items-center gap-1">
          {/* Notifications Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setShowNotifications((prev) => !prev);
                setMobileMenu(false);
              }}
              className="p-2 rounded-lg text-charcoal hover:bg-surface-high transition-colors relative"
              aria-label="Notifications"
            >
              <Bell size={20} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-terracotta text-white text-[10px] font-semibold rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-outline-variant rounded-xl shadow-sm overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-charcoal">Notifications</h3>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] bg-terracotta-light text-terracotta-ink font-medium">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs text-sage-dark hover:underline font-medium"
                      >
                        Mark all read
                      </button>
                    )}
                    <Link
                      to="/notifications"
                      onClick={() => setShowNotifications(false)}
                      className="text-xs text-on-surface-variant hover:text-charcoal"
                    >
                      View all
                    </Link>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-outline-variant/60">
                  {notifications.length === 0 ? (
                    <p className="p-6 text-center text-sm text-on-surface-variant">
                      No notifications yet
                    </p>
                  ) : (
                    notifications.slice(0, 6).map((n) => (
                      <Link
                        key={n._id}
                        to={n.link || '/notifications'}
                        onClick={() => {
                          if (!n.read) markAsRead(n._id).catch(() => {});
                          setShowNotifications(false);
                        }}
                        className={`block p-3.5 hover:bg-surface-low transition-colors ${
                          !n.read ? 'bg-sage-light/25' : ''
                        }`}
                      >
                        <p className="text-sm font-medium text-charcoal">{n.title}</p>
                        <p className="text-xs text-on-surface-variant mt-0.5 line-clamp-2">
                          {n.message}
                        </p>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Menu Toggle */}
          <button
            type="button"
            onClick={() => {
              setMobileMenu((prev) => !prev);
              setShowNotifications(false);
            }}
            className="p-2 rounded-lg text-charcoal hover:bg-surface-high transition-colors"
            aria-label={mobileMenu ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenu}
          >
            {mobileMenu ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenu && (
        <nav
          className="bg-beige border-t border-outline-variant px-3 py-3 space-y-1 max-h-[calc(100vh-3.5rem)] overflow-y-auto"
          aria-label="Mobile navigation"
        >
          {navLinks.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenu(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-sage-dark text-white'
                    : 'text-charcoal hover:bg-surface-high'
                }`}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {user?.role === 'admin' && (
            <Link
              to="/admin"
              onClick={() => setMobileMenu(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                location.pathname === '/admin'
                  ? 'bg-sage-dark text-white'
                  : 'text-on-surface-variant hover:text-charcoal hover:bg-surface-high'
              }`}
            >
              <Shield size={18} aria-hidden="true" />
              <span>Admin console</span>
            </Link>
          )}

          <div className="pt-2 mt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-on-surface-variant hover:text-charcoal hover:bg-surface-high transition-colors"
            >
              <LogOut size={18} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
