export function isAdminSubdomain(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  if (host.startsWith('admin.')) return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('portal') === 'admin';
}

export function isHostAdminPrefix(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase().startsWith('admin.');
}

export function supportsRealSubdomain(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  if (!host || host === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return false;
  }
  // Cloud preview hosts (Cloud Run / AI Studio) share a fixed wildcard cert for single hostname
  if (host.endsWith('.run.app') || host.endsWith('.ai.studio')) {
    return false;
  }
  return true;
}

export function getAdminLoginPath(): string {
  return isHostAdminPrefix() ? '/login' : '/admin/login';
}

export function getAdminDashboardPath(): string {
  return isHostAdminPrefix() ? '/' : '/admin';
}

export function getMainSiteHref(): string {
  if (typeof window === 'undefined') return '/';
  const { protocol, hostname, port } = window.location;
  if (hostname.toLowerCase().startsWith('admin.')) {
    const mainHost = hostname.slice(6);
    return `${protocol}//${mainHost}${port ? `:${port}` : ''}/`;
  }
  return '/';
}

export function getAdminPortalHref(): string {
  if (typeof window === 'undefined') return '/admin/login';
  const { protocol, hostname, port } = window.location;
  if (hostname.toLowerCase().startsWith('admin.')) {
    return '/';
  }
  if (supportsRealSubdomain()) {
    return `${protocol}//admin.${hostname}${port ? `:${port}` : ''}/`;
  }
  return '/admin/login';
}

export function getAdminPortalLabel(): string {
  if (typeof window === 'undefined') return 'admin.lazatrestaurant.pk';
  const host = window.location.hostname.toLowerCase();
  if (host.startsWith('admin.')) {
    return window.location.host;
  }
  const cleanHost = host.replace(/^www\./, '');
  return `admin.${cleanHost}`;
}
