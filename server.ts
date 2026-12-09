import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { validateOriginForCookies } from './server/auth.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { crmRouter } from './server/routes/crmRoutes.ts';
import { publicRouter } from './server/routes/publicRoutes.ts';
import { bootstrapSupabaseData } from './server/seedSupabase.ts';
import { getSupabaseAdmin, getSupabaseConfigStatus, requireSupabaseMiddleware } from './server/supabase.ts';

dotenv.config({ path: '.env.local' });
dotenv.config();

async function startServer() {
  // Non-blocking startup verification (app boots gracefully even if Supabase Secrets aren't added yet)
  await bootstrapSupabaseData();

  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Search Engine Discovery (Robots + Dynamic Sitemap excluding /admin and /api)
  app.get('/robots.txt', (req, res) => {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const baseUrl = (process.env.APP_URL || `${proto}://${host}`).replace(/\/$/, '');
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /admin/',
        'Disallow: /api/',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const baseUrl = (process.env.APP_URL || `${proto}://${host}`).replace(/\/$/, '');
    const today = new Date().toISOString().slice(0, 10);

    const staticRoutes = [
      { loc: '/', changefreq: 'daily', priority: '1.0' },
      { loc: '/menu', changefreq: 'daily', priority: '0.95' },
      { loc: '/reservations', changefreq: 'weekly', priority: '0.85' },
      { loc: '/gallery', changefreq: 'weekly', priority: '0.75' },
      { loc: '/about', changefreq: 'monthly', priority: '0.70' },
      { loc: '/contact', changefreq: 'monthly', priority: '0.70' },
      { loc: '/track', changefreq: 'weekly', priority: '0.60' },
    ];

    const categoryUrls: { loc: string; changefreq: string; priority: string }[] = [];
    if (getSupabaseConfigStatus().configured) {
      try {
        const supabase = getSupabaseAdmin();
        const { data: cats } = await supabase
          .from('categories')
          .select('slug')
          .eq('is_active', true)
          .order('display_order', { ascending: true });
        for (const c of cats || []) {
          if (c.slug) {
            categoryUrls.push({
              loc: `/menu?category=${encodeURIComponent(c.slug)}`,
              changefreq: 'daily',
              priority: '0.80',
            });
          }
        }
      } catch {
        // non-blocking sitemap fallback
      }
    }

    const urls = [...staticRoutes, ...categoryUrls]
      .map(
        (u) =>
          `  <url>\n    <loc>${baseUrl}${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n');

    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
      );
  });

  app.use('/api', validateOriginForCookies);
  app.use('/api', requireSupabaseMiddleware);
  app.use('/api', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin/crm', crmRouter);
  app.use('/api/admin', adminRouter);

  // Centralized API error handler
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('[API Error]', err.message);
      res.status(400).json({ error: err.message || 'An unexpected error occurred.' });
    }
  );

  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LAZAT RESTAURANT server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
