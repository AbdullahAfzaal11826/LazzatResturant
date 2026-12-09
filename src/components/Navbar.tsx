import { Menu, Moon, ShoppingBag, Sun, User, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useTheme } from '../context/ThemeContext';

const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/menu', label: 'Menu' },
  { to: '/about', label: 'About Us' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/reservations', label: 'Reservations' },
  { to: '/contact', label: 'Contact Us' },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { settings, cartCount, setCartOpen } = useStore();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const brandName = settings?.name || 'LAZAT RESTAURANT';

  return (
    <header className="no-print sticky top-0 z-40 h-16 bg-[#FAF7F2]/95 dark:bg-[#0B0B0B]/95 backdrop-blur-md border-b border-[#E5DEC9] dark:border-white/10 transition-colors">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand wordmark */}
        <Link
          to="/"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A64A] rounded"
        >
          {settings?.logo_url ? (
            <img
              src={settings.logo_url}
              alt={brandName}
              referrerPolicy="no-referrer"
              className="h-8 w-8 object-cover rounded"
            />
          ) : null}
          <span className="font-display text-lg sm:text-xl font-bold tracking-wider text-[#181411] dark:text-white">
            LAZAT <span className="text-[#9A6B16] dark:text-[#D4A64A] font-normal">RESTAURANT</span>
          </span>
        </Link>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  isActive
                    ? 'text-[#9A6B16] dark:text-[#D4A64A] border-[#9A6B16] dark:border-[#D4A64A]'
                    : 'text-[#5C5147] dark:text-[#E7DCCB]/85 border-transparent hover:text-[#181411] dark:hover:text-white hover:border-[#9A6B16]/40 dark:hover:border-white/30'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: Actions (Theme Toggle, Customer Auth, Cart, Order Now, Mobile Toggle) */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <Link
            to={user ? '/account' : '/login'}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#5C5147] hover:text-[#181411] dark:text-[#E7DCCB] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <User className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A]" />
            <span>{user ? user.name.split(' ')[0] : 'Login / Register'}</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-[#E7DCCB] hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/60 transition-colors shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#D4A64A]" />
            ) : (
              <Moon className="w-4 h-4 text-[#9A6B16]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label="Open order cart"
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-white hover:border-[#9A6B16] dark:hover:border-[#D4A64A]/60 transition-colors shrink-0"
          >
            <ShoppingBag className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A]" />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#B5121B] text-white text-[11px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate('/menu')}
            className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0"
          >
            Order Now
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-white"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#FAF7F2] dark:bg-[#171717] border-b border-[#E5DEC9] dark:border-white/10 px-4 py-4 space-y-2 shadow-lg">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#B5121B]/10 dark:bg-[#710D16]/40 text-[#9A6B16] dark:text-[#D4A64A]'
                    : 'text-[#5C5147] dark:text-[#E7DCCB] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#181411] dark:hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <div className="pt-2 border-t border-[#E5DEC9] dark:border-white/10 grid grid-cols-2 gap-2">
            <Link
              to="/track"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2.5 rounded-lg text-center text-xs font-medium bg-white dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-[#E7DCCB]"
            >
              Track Order
            </Link>
            <Link
              to={user ? '/account' : '/login'}
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2.5 rounded-lg text-center text-xs font-medium bg-white dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-[#E7DCCB]"
            >
              {user ? 'My Account' : 'Login / Register'}
            </Link>
          </div>
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-xs font-medium text-[#5C5147] dark:text-[#E7DCCB] inline-flex items-center gap-1.5"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#D4A64A]" /> Light Mode
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#9A6B16]" /> Dark Mode
                </>
              )}
            </button>
            <Link
              to="/menu"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-2 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
            >
              Order Now
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
