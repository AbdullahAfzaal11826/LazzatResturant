import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

interface RouteMeta {
  title: string;
  description: string;
  robots?: string;
}

const ROUTE_META: Record<string, RouteMeta> = {
  '/': {
    title: 'LAZAT RESTAURANT — The Real Taste of Punjab | Lahore',
    description:
      'Authentic Pakistani & Punjabi restaurant in Gulberg Lahore. Order sizzling Karahi, live charcoal BBQ, Roghni Naan, Fresh Lassi, or reserve a table.',
  },
  '/menu': {
    title: 'Our Menu — Karahi, Charcoal BBQ & Punjabi Specialties | LAZAT',
    description:
      'Explore the full LAZAT menu: Chicken & Mutton Karahi, Grilled Fish, Seekh Kebabs, Roghni Naan, Raita, Fresh Lassi, and Family Combos.',
  },
  '/reservations': {
    title: 'Book a Table — Family & Private Dining | LAZAT RESTAURANT',
    description:
      'Reserve your dining table online at LAZAT Restaurant, Gulberg III Lahore. Instant slot availability for family dinners and celebrations.',
  },
  '/track': {
    title: 'Track Your Order — Live Kitchen & Delivery Updates | LAZAT',
    description:
      'Follow real-time preparation and delivery progress for your LAZAT Restaurant order using your order number.',
  },
  '/gallery': {
    title: 'Culinary Gallery — Dishes & Dining Ambience | LAZAT',
    description:
      'View authentic Pakistani dishes, sizzling iron karahis, live charcoal grills, and the dining room atmosphere at LAZAT Restaurant.',
  },
  '/about': {
    title: 'Our Heritage & Story | LAZAT RESTAURANT',
    description:
      'Discover the Punjabi culinary traditions, hand-sorted spices, and hospitality behind LAZAT Restaurant in Lahore.',
  },
  '/contact': {
    title: 'Contact & Location — Gulberg III Lahore | LAZAT RESTAURANT',
    description:
      'Visit LAZAT Restaurant on Main Boulevard Gulberg III, Lahore. View opening hours, phone, WhatsApp, and hospitality desk.',
  },
  '/cart': {
    title: 'Your Order Cart | LAZAT RESTAURANT',
    description: 'Review your selected Pakistani dishes, portions, and promo codes.',
  },
  '/checkout': {
    title: 'Checkout — Delivery, Pickup & Payment | LAZAT RESTAURANT',
    description: 'Complete your food order with Cash on Delivery, JazzCash, EasyPaisa, Card, or Bank Transfer.',
  },
  '/account': {
    title: 'My Account, Orders & Rewards | LAZAT RESTAURANT',
    description: 'Manage your saved addresses, favorite dishes, order history, and loyalty points.',
    robots: 'noindex, nofollow',
  },
  '/login': {
    title: 'Guest Sign In | LAZAT RESTAURANT',
    description: 'Sign in to your LAZAT Restaurant account for faster checkout and loyalty rewards.',
    robots: 'noindex, nofollow',
  },
  '/register': {
    title: 'Create Account | LAZAT RESTAURANT',
    description: 'Register a guest account at LAZAT Restaurant for saved addresses and loyalty points.',
    robots: 'noindex, nofollow',
  },
};

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function SeoManager() {
  const { pathname } = useLocation();
  const { settings } = useStore();

  useEffect(() => {
    const isAdminRoute = pathname.startsWith('/admin');
    const matched = isAdminRoute
      ? {
          title: 'LAZAT Management Portal',
          description: 'Restricted operations dashboard.',
          robots: 'noindex, nofollow',
        }
      : ROUTE_META[pathname] || {
          title: `${settings?.name || 'LAZAT RESTAURANT'} — The Real Taste of Punjab`,
          description:
            settings?.tagline ||
            'Authentic Pakistani Punjabi cuisine, online ordering, and table reservations.',
        };

    document.title = matched.title;
    upsertMeta('name', 'description', matched.description);
    upsertMeta('property', 'og:title', matched.title);
    upsertMeta('property', 'og:description', matched.description);
    upsertMeta('name', 'robots', matched.robots || 'index, follow');

    const canonicalUrl = `${window.location.origin}${pathname}`;
    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
  }, [pathname, settings?.name, settings?.tagline]);

  return null;
}
