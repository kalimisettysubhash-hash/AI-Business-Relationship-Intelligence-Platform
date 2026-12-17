export function validateApprovedHttpUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Invalid Hindsight URL' };
  }

  if (url.protocol !== 'https:' && process.env.NODE_ENV === 'production') {
    return { ok: false, error: 'Hindsight URL must use HTTPS in production' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: 'Hindsight URL must use HTTP or HTTPS' };
  }

  const host = url.hostname.toLowerCase();
  const approvedHosts = (process.env.HINDSIGHT_ALLOWED_HOSTS || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (approvedHosts.length > 0 && !approvedHosts.includes(host)) {
    return { ok: false, error: 'Hindsight host is not allowlisted' };
  }

  const blockedHosts = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '169.254.169.254']);
  if (blockedHosts.has(host) || host.endsWith('.localhost') || host.endsWith('.local')) {
    return { ok: false, error: 'Private and metadata destinations are blocked' };
  }
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.)/.test(host)) {
    return { ok: false, error: 'Private network destinations are blocked' };
  }
  return { ok: true, url };
}
