import type { NextFunction, Request, Response } from 'express';
import { createSupabaseAnonClient, getSupabaseAdmin, getSupabaseConfigStatus } from './supabase.ts';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin' | 'super_admin';
  avatar_url?: string;
  date_of_birth?: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  accessToken?: string;
}

function buildCookieString(req: Request, name: string, value: string, maxAgeSeconds: number): string {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function setAuthCookie(
  req: Request,
  res: Response,
  token: string,
  refreshToken?: string | null
): void {
  const cookies = [buildCookieString(req, 'lazat_token', token, 7 * 24 * 60 * 60)];
  if (refreshToken) {
    cookies.push(buildCookieString(req, 'lazat_refresh', refreshToken, 30 * 24 * 60 * 60));
  }
  res.setHeader('Set-Cookie', cookies);
}

export function clearAuthCookie(req: Request, res: Response): void {
  res.setHeader('Set-Cookie', [
    buildCookieString(req, 'lazat_token', '', 0),
    buildCookieString(req, 'lazat_refresh', '', 0),
  ]);
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    map[key] = val;
  }
  return map;
}

export function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.lazat_token || null;
}

export function extractRefreshToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies.lazat_refresh || null;
}

export async function resolveUserFromRequest(
  req: Request,
  res?: Response
): Promise<{ user: AuthUser; token: string } | null> {
  if (!getSupabaseConfigStatus().configured) return null;
  let token = extractToken(req);
  const refreshToken = extractRefreshToken(req);
  if (!token && !refreshToken) return null;

  try {
    const supabase = getSupabaseAdmin();
    let authUser = null;

    if (token) {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user) {
        authUser = data.user;
      }
    }

    if (!authUser && refreshToken) {
      const anon = createSupabaseAnonClient();
      const { data: refreshed, error: refErr } = await anon.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (!refErr && refreshed?.session && refreshed.user) {
        authUser = refreshed.user;
        token = refreshed.session.access_token;
        if (res && !res.headersSent) {
          setAuthCookie(req, res, refreshed.session.access_token, refreshed.session.refresh_token);
        }
      }
    }

    if (!authUser || !token) return null;

    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, avatar_url, date_of_birth')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profErr) {
      console.error('[Auth] Profile lookup failed:', profErr.message);
      return null;
    }

    if (!profile) {
      const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
      const fullName =
        typeof meta.full_name === 'string' && meta.full_name.trim()
          ? meta.full_name.trim()
          : (authUser.email || 'Guest').split('@')[0];
      const phone = typeof meta.phone === 'string' ? meta.phone.trim() : '';
      const { data: inserted } = await supabase
        .from('profiles')
        .upsert(
          {
            id: authUser.id,
            full_name: fullName,
            email: (authUser.email || '').toLowerCase(),
            phone,
            role: 'customer',
          },
          { onConflict: 'id' }
        )
        .select('id, full_name, email, phone, role, avatar_url, date_of_birth')
        .single();

      if (!inserted) return null;
      return {
        token,
        user: {
          id: inserted.id,
          name: inserted.full_name,
          email: inserted.email,
          phone: inserted.phone,
          role: inserted.role,
          avatar_url: inserted.avatar_url || '',
          date_of_birth: inserted.date_of_birth || null,
        },
      };
    }

    return {
      token,
      user: {
        id: profile.id,
        name: profile.full_name,
        email: profile.email,
        phone: profile.phone,
        role: profile.role,
        avatar_url: profile.avatar_url || '',
        date_of_birth: profile.date_of_birth || null,
      },
    };
  } catch {
    return null;
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const resolved = await resolveUserFromRequest(req, res);
  if (resolved) {
    req.user = resolved.user;
    req.accessToken = resolved.token;
  }
  next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const resolved = await resolveUserFromRequest(req, res);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = resolved.user;
  req.accessToken = resolved.token;
  next();
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const resolved = await resolveUserFromRequest(req, res);
  if (!resolved) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return;
  }
  if (resolved.user.role !== 'admin' && resolved.user.role !== 'super_admin') {
    res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
    return;
  }
  req.user = resolved.user;
  req.accessToken = resolved.token;
  next();
}

export function validateOriginForCookies(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  if (
    req.path.startsWith('/payments/callback/') ||
    req.originalUrl.startsWith('/api/payments/callback/')
  ) {
    next();
    return;
  }
  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  const hasXrw = req.headers['x-requested-with'] === 'XMLHttpRequest';
  if (hasBearer || hasXrw) {
    next();
    return;
  }
  const origin = req.headers.origin;
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && rawHost) {
    try {
      const originHost = new URL(origin).host;
      const cleanOrigin = originHost.replace(/^admin\./, '');
      const cleanHost = rawHost.replace(/^admin\./, '');
      if (originHost === rawHost || cleanOrigin === cleanHost) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Invalid request origin.' });
}
