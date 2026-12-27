import { Outlet, NavLink } from 'react-router-dom';
import { LayoutDashboard, Search, MessageSquare, Handshake, User } from 'lucide-react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';

const mobileNavItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Home' },
  { to: '/discover', icon: Search, label: 'Discover' },
  { to: '/messages', icon: MessageSquare, label: 'Messages' },
  { to: '/mentorship', icon: Handshake, label: 'Mentors' },
  { to: '/profile', icon: User, label: 'Profile' },
];

export default function MainLayout() {
  return (
    <div className="min-h-screen bg-ivory text-charcoal flex">
      {/* Desktop persistent left rail (256px) */}
      <Sidebar />

      {/* Mobile top bar (< 1024px) */}
      <Navbar />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 pt-14 pb-20 lg:pt-0 lg:pb-0">
        <main className="max-w-[1120px] mx-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-beige border-t border-outline-variant px-2 py-1.5 flex justify-around items-center"
        aria-label="Primary mobile navigation"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-1 px-2.5 rounded-lg text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-sage-dark font-semibold'
                    : 'text-on-surface-variant hover:text-charcoal'
                }`
              }
            >
              <Icon size={19} className="mb-0.5" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
