import { CheckCircle2, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/api';

export function ContactPage() {
  const { settings } = useStore();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (user) {
      setName((v) => v || user.name);
      setEmail((v) => v || user.email);
      setPhone((v) => v || user.phone || '');
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setError('');
    setSubmitting(true);
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          subject: subject.trim() || 'Website Inquiry',
          message: message.trim(),
        }),
      });
      setSent(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send your message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappDigits = (settings?.whatsapp || '+923008451920').replace(/[^0-9]/g, '');

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B0B0B] py-12 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        <div className="border-b border-[#E5DEC9] dark:border-white/10 pb-8 space-y-3">
          <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            Hospitality Desk
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#181411] dark:text-white">
            Contact Us
          </h1>
          <p className="text-sm sm:text-base text-[#5C5147] dark:text-[#E7DCCB]/80 max-w-2xl">
            Questions about group dining, catering platters, or an active order? Reach our Lahore hospitality desk directly.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="space-y-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-5">
              <div className="flex items-start gap-3.5">
                <MapPin className="w-5 h-5 text-[#B5121B] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-[#181411] dark:text-white text-sm">
                    Restaurant Address
                  </h3>
                  <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 mt-1">
                    {settings?.address || 'Plot 48, Block C-3, Main Boulevard Gulberg III, Lahore, Pakistan'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <Clock className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-[#181411] dark:text-white text-sm">
                    Opening Hours
                  </h3>
                  <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 mt-1">
                    {settings?.opening_hours || 'Mon – Sun: 12:00 PM – 12:30 AM'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <Phone className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-[#181411] dark:text-white text-sm">Telephone</h3>
                  <p className="text-sm font-mono text-[#5C5147] dark:text-[#E7DCCB]/80 mt-1 tabular-nums">
                    {settings?.phone || '+92 42 3578 4920'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <Mail className="w-5 h-5 text-[#9A6B16] dark:text-[#D4A64A] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-[#181411] dark:text-white text-sm">Email</h3>
                  <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 mt-1">
                    {settings?.email || 'hospitality@lazatrestaurant.pk'}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5DEC9] dark:border-white/10 flex flex-wrap gap-3">
                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4A64A] text-[#0B0B0B] text-xs font-semibold hover:bg-[#c19338] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Chat on WhatsApp
                </a>
                <Link
                  to="/track"
                  className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/15 text-xs font-semibold text-[#181411] dark:text-white hover:border-[#9A6B16] dark:hover:border-[#D4A64A]"
                >
                  Track an Active Order
                </Link>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10">
            {sent ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-4">
                <CheckCircle2 className="w-10 h-10 text-[#9A6B16] dark:text-[#D4A64A]" />
                <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white">
                  Message Received
                </h2>
                <p className="text-sm text-[#5C5147] dark:text-[#E7DCCB]/80 max-w-sm">
                  Thank you for writing to Lazat Restaurant. Our manager will respond to your email shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-5 py-2.5 rounded-lg bg-[#B5121B] text-white text-xs font-semibold"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <h2 className="font-display text-2xl font-bold text-[#181411] dark:text-white mb-2">
                  Send an Inquiry
                </h2>
                {error && (
                  <div className="p-3 rounded-lg bg-[#B5121B]/10 dark:bg-[#710D16]/40 border border-[#B5121B] text-xs text-[#B5121B] dark:text-white">
                    {error}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                      Phone (Optional)
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+92 300 1234567"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Catering, Group Booking, Order Help"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                    Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    minLength={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can our team assist you?"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? 'Sending Message...' : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
