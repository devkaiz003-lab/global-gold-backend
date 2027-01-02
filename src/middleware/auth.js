import { supabaseAdmin } from '../config/supabase.js';
import { pool } from '../config/database.js';

export async function requireAuth(req, res, next) {
  try {
    const authorization = req.get('authorization') || '';
    const match = authorization.match(/^Bearer\\s+(.+)$/i);
    const token = match?.[1]?.trim();

    if (!token) return res.status(401).json({ error: 'Bearer access token required' });
    if (!supabaseAdmin) return res.status(503).json({ error: 'Authentication verifier is not configured' });
    if (!pool) return res.status(503).json({ error: 'Database is not configured' });

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: 'Invalid or expired access token' });

    const profileResult = await pool.query(
      'select role, status from public.profiles where id = $1',
      [data.user.id]
    );
    const profile = profileResult.rows[0];
    if (!profile?.role) return res.status(403).json({ error: 'User profile is not provisioned' });
    if (profile.status && profile.status !== 'ACTIVE') {
      return res.status(403).json({ error: 'Account is not active' });
    }

    req.user = data.user;
    req.role = profile.role;
    req.accountStatus = profile.status || 'ACTIVE';
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => roles.includes(req.role)
    ? next()
    : res.status(403).json({ error: 'Insufficient permissions' });
}
