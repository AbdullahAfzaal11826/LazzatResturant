import { Eye, EyeOff, Globe, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import {
  getAdminDashboardPath,
  getAdminPortalLabel,
  getMainSiteHref,
  isAdminSubdomain,
} from '../lib/portal';

export function AdminLoginPage() {
  const { isAdmin, adminLogin, adminSetup } = useAuth();
  const navigate = useNavigate();

  const [checkingSetup, setCheckingSetup] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [name, setName] = useState('Lazat Administrator');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const dashboardPath = getAdminDashboardPath();
  const mainSiteHref = getMainSiteHref();
  const subdomainMode = isAdminSubdomain();

  useEffect(() => {
    apiFetch<{ needsSetup: boolean }>('/api/admin/bootstrap-status')
      .then((res) => setNeedsSetup(res.needsSetup))
      .catch(() => setNeedsSetup(false))
      .finally(() => setCheckingSetup(false));
  }, []);

  if (isAdmin) {
    return <Navigate to={dashboardPath} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (needsSetup) {
        await adminSetup({
          name: name.trim() || 'Lazat Administrator',
          email: identifier.trim(),
          password,
        });
      } else {
        await adminLogin(identifier.trim(), password);
      }
      navigate(dashboardPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0B] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md p-8 rounded-2xl bg-[#171717] border border-[#D4A64A]/30 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#710D16]/40 border border-[#D4A64A]/40 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-[#D4A64A]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-widest text-[#D4A64A] uppercase">
              Restricted Management Portal
            </p>
            <h1 className="font-display text-2xl font-bold text-white">
              {needsSetup ? 'Initial Admin Setup' : 'Administrator Login'}
            </h1>
          </div>
        </div>

        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0B0B] border border-white/10 text-[11px] font-mono text-[#E7DCCB]/75">
          <span className="inline-flex items-center gap-1.5 text-[#D4A64A] truncate">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            {getAdminPortalLabel()}
          </span>
          <span className="text-[#E7DCCB]/50 shrink-0">Dedicated Admin</span>
        </div>

        {needsSetup && !checkingSetup && (
          <div className="p-3.5 rounded-lg bg-[#0B0B0B] border border-[#D4A64A]/30 text-xs text-[#E7DCCB]/85 leading-relaxed">
            No administrator account has been configured yet. Create the primary administrator login (for example username <span className="font-mono text-[#D4A64A]">admin</span>) below. This one-time setup locks automatically once claimed.
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-[#710D16]/40 border border-[#B5121B] text-xs text-white space-y-1.5">
            <p>{error}</p>
            <p className="text-[11px] text-[#E7DCCB]/80 leading-relaxed">
              Need to reset or assign credentials? Set{' '}
              <span className="font-mono text-[#D4A64A]">ADMIN_USERNAME</span> and{' '}
              <span className="font-mono text-[#D4A64A]">ADMIN_PASSWORD</span> in AI Studio{' '}
              <strong>Settings → Secrets</strong> and restart the server, or use Forgot Password.
            </p>
          </div>
        )}

        {checkingSetup ? (
          <div className="py-8 text-center text-xs text-[#E7DCCB]/60">Checking portal status...</div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {needsSetup && (
              <div>
                <label className="block text-xs font-semibold text-[#E7DCCB] mb-1.5">
                  Administrator Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Restaurant Owner / Manager"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#E7DCCB] mb-1.5">
                Admin Username or Email
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin or admin@lazatrestaurant.pk"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#E7DCCB]">
                  Password {needsSetup ? '(min 8 characters)' : ''}
                </label>
                {!needsSetup && (
                  <Link
                    to="/forgot-password"
                    className="text-[11px] text-[#D4A64A] hover:underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  minLength={needsSetup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-[#0B0B0B] border border-white/10 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#E7DCCB]/60 hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold transition-colors"
            >
              {submitting
                ? 'Verifying...'
                : needsSetup
                ? 'Create Administrator Account'
                : 'Sign In to Dashboard'}
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-white/10 text-center">
          {subdomainMode || mainSiteHref.startsWith('http') ? (
            <a href={mainSiteHref} className="text-xs text-[#E7DCCB]/60 hover:text-white">
              Return to Lazat Restaurant Storefront
            </a>
          ) : (
            <Link to="/" className="text-xs text-[#E7DCCB]/60 hover:text-white">
              Return to Lazat Restaurant Storefront
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
