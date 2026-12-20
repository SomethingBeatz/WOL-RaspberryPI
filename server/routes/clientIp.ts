import { Request } from 'express';

/**
 * Returns the caller's IP address.
 *
 * X-Forwarded-For is set by the client, so trusting it lets anyone pick their own
 * IP - which would bypass the login rate limit and fake the wake history.
 * It is only honoured when TRUST_PROXY=true (i.e. you run behind a reverse proxy
 * such as Nginx Proxy Manager or Caddy that sets the header itself).
 */
export function getClientIp(req: Request): string {
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = req.headers['x-forwarded-for'];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
    if (first) return first;
  }
  const raw = req.socket.remoteAddress || '127.0.0.1';
  return raw.startsWith('::ffff:') ? raw.substring(7) : raw;
}
