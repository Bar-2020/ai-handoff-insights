import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

function same(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Accepts `Authorization: Bearer <token>` (AI agent service) or HTTP Basic
 * with the token as password (mod_json_cdr's `cred` setting is user:password).
 */
export function requireIngestToken(token: string): RequestHandler {
  return (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, value = ''] = header.split(' ');
    let supplied = '';
    if (scheme?.toLowerCase() === 'bearer') supplied = value;
    if (scheme?.toLowerCase() === 'basic') {
      const decoded = Buffer.from(value, 'base64').toString('utf8');
      supplied = decoded.slice(decoded.indexOf(':') + 1);
    }
    if (supplied && same(supplied, token)) return next();
    res.status(401).json({ error: 'invalid ingest token' });
  };
}
