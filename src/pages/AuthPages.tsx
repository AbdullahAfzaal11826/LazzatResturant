import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { getSupabaseClient, onSupabaseClientReady } from '../lib/supabase';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const u = await login(email, password);
      if (u.role === 'admin' || u.role === 'super_admin') navigate('/admin');
      else navigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-[#FAF7F2] dark:bg-[#0B0B0B] flex items-center justify-center px-4 py-14 transition-colors">
      <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-6 shadow-sm dark:shadow-none">
        <div>
          <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            Lazat Hospitality
          </p>
          <h1 className="font-display text-3xl font-bold text-[#181411] dark:text-white mt-1">
            Customer Sign In
          </h1>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#B5121B]/10 dark:bg-[#710D16]/40 border border-[#B5121B] text-xs text-[#B5121B] dark:text-white">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white focus:outline-none focus:border-[#9A6B16] dark:focus:border-[#D4A64A]"
            />
          </div>
          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs text-[#9A6B16] dark:text-[#D4A64A] hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold transition-colors"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p className="text-xs text-center text-[#5C5147] dark:text-[#E7DCCB]/75">
          New to Lazat Restaurant?{' '}
          <Link
            to="/register"
            className="text-[#9A6B16] dark:text-[#D4A64A] font-semibold hover:underline"
          >
            Create an Account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({
        name,
        email,
        phone,
        password,
        date_of_birth: dateOfBirth || undefined,
        marketing_consent: marketingConsent,
      });
      navigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-[#FAF7F2] dark:bg-[#0B0B0B] flex items-center justify-center px-4 py-14 transition-colors">
      <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-6 shadow-sm dark:shadow-none">
        <div>
          <p className="text-xs font-medium tracking-widest text-[#9A6B16] dark:text-[#D4A64A] uppercase">
            Join Lazat
          </p>
          <h1 className="font-display text-3xl font-bold text-[#181411] dark:text-white mt-1">
            Create Account
          </h1>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#B5121B]/10 dark:bg-[#710D16]/40 border border-[#B5121B] text-xs text-[#B5121B] dark:text-white">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
                Date of Birth{' '}
                <span className="text-[#73675B] dark:text-[#E7DCCB]/50">(Birthday rewards)</span>
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5C5147] dark:text-[#E7DCCB] mb-1.5">
              Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
            />
          </div>
          <label className="flex items-start gap-2.5 text-xs text-[#5C5147] dark:text-[#E7DCCB]/80 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              className="mt-0.5 accent-[#9A6B16] dark:accent-[#D4A64A]"
            />
            <span>
              Send me special Punjabi food offers, VIP rewards & birthday vouchers via Email or WhatsApp (you can unsubscribe anytime).
            </span>
          </label>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] text-white text-sm font-semibold"
          >
            {loading ? 'Creating Account...' : 'Register'}
          </button>
        </form>

        <p className="text-xs text-center text-[#5C5147] dark:text-[#E7DCCB]/75">
          Already registered?{' '}
          <Link
            to="/login"
            className="text-[#9A6B16] dark:text-[#D4A64A] font-semibold hover:underline"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-[#FAF7F2] dark:bg-[#0B0B0B] flex items-center justify-center px-4 py-14 transition-colors">
      <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-5">
        <h1 className="font-display text-3xl font-bold text-[#181411] dark:text-white">
          Reset Password
        </h1>
        {message && (
          <div className="p-4 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#9A6B16]/40 dark:border-[#D4A64A]/40 text-xs text-[#5C5147] dark:text-[#E7DCCB] space-y-2">
            <p>{message}</p>
          </div>
        )}
        {error && <p className="text-xs text-[#B5121B]">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your registered email"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {loading ? 'Sending Reset Email...' : 'Send Password Reset Email'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const hashParams = new URLSearchParams(
    typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '') : ''
  );
  const initialToken = hashParams.get('access_token') || params.get('token') || '';
  const recoveryCode = params.get('code') || '';
  const tokenHash = params.get('token_hash') || '';
  const recoveryType = params.get('type') || '';

  const [accessToken, setAccessToken] = useState(initialToken);
  const [hasBrowserSession, setHasBrowserSession] = useState(false);
  const [verifyingLink, setVerifyingLink] = useState(Boolean(!initialToken && (recoveryCode || tokenHash)));
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (initialToken) {
      setAccessToken(initialToken);
      setVerifyingLink(false);
      return;
    }

    let cancelled = false;
    const resolveRecoverySession = async (client: ReturnType<typeof getSupabaseClient>) => {
      if (!client || cancelled) return;
      try {
        if (recoveryCode) {
          const { data, error: exErr } = await client.auth.exchangeCodeForSession(recoveryCode);
          if (!exErr && data.session?.access_token && !cancelled) {
            setAccessToken(data.session.access_token);
            setHasBrowserSession(true);
            return;
          }
        }
        if (tokenHash && recoveryType === 'recovery') {
          const { data, error: otpErr } = await client.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          if (!otpErr && data.session?.access_token && !cancelled) {
            setAccessToken(data.session.access_token);
            setHasBrowserSession(true);
            return;
          }
        }
        const { data } = await client.auth.getSession();
        if (data.session?.access_token && !cancelled) {
          setAccessToken(data.session.access_token);
          setHasBrowserSession(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to validate recovery link.');
        }
      } finally {
        if (!cancelled) setVerifyingLink(false);
      }
    };

    const current = getSupabaseClient();
    if (current) {
      resolveRecoverySession(current);
    } else if (!recoveryCode && !tokenHash) {
      setVerifyingLink(false);
    }
    const unsub = onSupabaseClientReady((client) => {
      resolveRecoverySession(client);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [initialToken, recoveryCode, tokenHash, recoveryType]);

  const authorized = Boolean(accessToken || hasBrowserSession);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (accessToken) {
        await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ accessToken, password }),
        });
      } else {
        const client = getSupabaseClient();
        if (!client) throw new Error('Recovery session unavailable. Please reopen the link from your email.');
        const { error: updErr } = await client.auth.updateUser({ password });
        if (updErr) throw updErr;
      }
      setDone(true);
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-[#FAF7F2] dark:bg-[#0B0B0B] flex items-center justify-center px-4 py-14 transition-colors">
      <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-[#171717] border border-[#E5DEC9] dark:border-white/10 space-y-5">
        <h1 className="font-display text-3xl font-bold text-[#181411] dark:text-white">
          Choose New Password
        </h1>
        {verifyingLink && (
          <p className="text-xs text-[#9A6B16] dark:text-[#D4A64A] bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#9A6B16]/30 dark:border-[#D4A64A]/30 p-3 rounded-lg">
            Verifying your recovery link...
          </p>
        )}
        {!verifyingLink && !authorized && !done && (
          <p className="text-xs text-[#9A6B16] dark:text-[#D4A64A] bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#9A6B16]/30 dark:border-[#D4A64A]/30 p-3 rounded-lg">
            Open the recovery link sent to your email to authorize setting a new password.
          </p>
        )}
        {done ? (
          <p className="text-sm text-[#9A6B16] dark:text-[#D4A64A]">
            Password updated! Redirecting to login...
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="text-xs text-[#B5121B]">{error}</p>}
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#0B0B0B] border border-[#E5DEC9] dark:border-white/10 text-sm text-[#181411] dark:text-white"
            />
            <button
              type="submit"
              disabled={!authorized || verifyingLink || submitting}
              className="w-full py-3 rounded-lg bg-[#B5121B] hover:bg-[#710D16] disabled:opacity-50 text-white text-sm font-semibold"
            >
              {submitting ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
