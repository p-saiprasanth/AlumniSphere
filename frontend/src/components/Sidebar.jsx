import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Search,
  Users,
  MessageSquare,
  Handshake,
  Briefcase,
  Bell,
  User,
  Shield,
  LogOut,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../context/contexts';
import { useNotifications } from '../context/contexts';

const links = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/discover', icon: Search, label: 'Alumni directory' },
  { to: '/connections', icon: Users, label: 'Connections' },
  { to: '/messages', icon: MessageSquare, label: 'Messages' },
  { to: '/mentorship', icon: Handshake, label: 'Mentorship' },
  { to: '/opportunities', icon: Briefcase, label: 'Opportunities' },
  { to: '/notifications', icon: Bell, label: 'Notifications', showBadge: true },
  { to: '/profile', icon: User, label: 'Profile' },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-beige border-r border-outline-variant h-screen sticky top-0 select-none">
      {/* Brand Header */}
      <div className="px-5 py-6">
        <Link to="/dashboard" className="flex items-center gap-3 focus-visible:outline-none">
          <div className="w-9 h-9 rounded-lg bg-sage-dark flex items-center justify-center shrink-0">
            <GraduationCap size={20} className="text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-semibold text-lg text-charcoal tracking-tight">
            AlumniSphere
          </span>
        </Link>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {links.map((item) => {
          const Icon = item.icon;
          const { to, label, showBadge } = item;
          return (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-sage-dark text-white'
                    : 'text-charcoal hover:bg-surface-high'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      size={18}
                      className={isActive ? 'text-white shrink-0' : 'text-on-surface-variant shrink-0'}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {showBadge && unreadCount > 0 && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold flex items-center justify-center ${
                        isActive ? 'bg-white text-sage-dark' : 'bg-terracotta text-white'
                      }`}
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Utility Actions */}
      <div className="px-3 py-4 mt-2 border-t border-outline-variant space-y-1">
        {user?.role === 'admin' && (
          <NavLink
            to="/admin"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-sage-dark text-white'
                  : 'text-on-surface-variant hover:text-charcoal hover:bg-surface-high'
              }`
            }
          >
            <Shield size={18} aria-hidden="true" />
            <span>Admin console</span>
          </NavLink>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-on-surface-variant hover:text-charcoal hover:bg-surface-high transition-colors duration-150"
        >
          <LogOut size={18} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
