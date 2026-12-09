import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export function Footer() {
  const { settings } = useStore();

  return (
    <footer className="no-print bg-[#F2ECE1] dark:bg-[#0B0B0B] border-t border-[#E5DEC9] dark:border-white/10 pt-16 pb-10 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-[#E5DEC9] dark:border-white/10">
          {/* Brand Column */}
          <div className="space-y-4">
            <Link to="/" className="inline-block font-display text-2xl font-bold tracking-wider text-[#181411] dark:text-white">
              LAZAT <span className="text-[#9A6B16] dark:text-[#D4A64A] font-normal">RESTAURANT</span>
            </Link>
            <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 leading-relaxed">
              {settings?.tagline || 'LAZAT — HAR NIWAL MEIN ASLI PUNJABI ZAIKA.'}
            </p>
            <p className="text-xs text-[#73675B] dark:text-[#E7DCCB]/60 leading-relaxed">
              Freshly prepared traditional iron-wok karahi, live charcoal grills, and warm family hospitality.
            </p>
          </div>

          {/* Navigation Links */}
          <div>
            <h3 className="font-display text-base font-semibold text-[#9A6B16] dark:text-[#D4A64A] mb-4">
              Explore
            </h3>
            <ul className="space-y-2.5 text-sm text-[#5C5147] dark:text-[#E7DCCB]/80">
              <li>
                <Link to="/menu" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  Full Menu
                </Link>
              </li>
              <li>
                <Link to="/reservations" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  Book a Table
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  Our Gallery
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  About Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Hours */}
          <div>
            <h3 className="font-display text-base font-semibold text-[#9A6B16] dark:text-[#D4A64A] mb-4">
              Visit & Hours
            </h3>
            <ul className="space-y-3 text-sm text-[#5C5147] dark:text-[#E7DCCB]/80">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#B5121B] shrink-0 mt-0.5" />
                <span>{settings?.address || 'Plot 48, Block C-3, Main Boulevard Gulberg III, Lahore'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                <span>{settings?.opening_hours || 'Mon – Sun: 12:00 PM – 12:30 AM'}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A] shrink-0" />
                <span className="tabular-nums">{settings?.phone || '+92 42 3578 4920'}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#9A6B16] dark:text-[#D4A64A] shrink-0" />
                <span>{settings?.email || 'hospitality@lazatrestaurant.pk'}</span>
              </li>
            </ul>
          </div>

          {/* Quick Actions & Social */}
          <div>
            <h3 className="font-display text-base font-semibold text-[#9A6B16] dark:text-[#D4A64A] mb-4">
              Guest Services
            </h3>
            <ul className="space-y-2.5 text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 mb-5">
              <li>
                <Link to="/cart" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  Customer Account
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#181411] dark:hover:text-white transition-colors">
                  Contact & Feedback
                </Link>
              </li>
            </ul>
            <div className="flex items-center gap-3 text-xs">
              {settings?.instagram_url && (
                <a
                  href={settings.instagram_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-[#E7DCCB] hover:border-[#9A6B16] dark:hover:border-[#D4A64A] transition-colors"
                >
                  Instagram
                </a>
              )}
              {settings?.facebook_url && (
                <a
                  href={settings.facebook_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 text-[#181411] dark:text-[#E7DCCB] hover:border-[#9A6B16] dark:hover:border-[#D4A64A] transition-colors"
                >
                  Facebook
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#73675B] dark:text-[#E7DCCB]/60">
          <p>© {new Date().getFullYear()} {settings?.name || 'LAZAT RESTAURANT'}. All rights reserved.</p>
          <p>Authentic Pakistani Punjabi Cuisine · Lahore</p>
        </div>
      </div>
    </footer>
  );
}
