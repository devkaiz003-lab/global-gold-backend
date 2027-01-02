import { supabaseAdmin } from '../config/supabase.js';
import { pool } from '../config/database.js';

export async function requireAuth(req, res, next) {
  try {
    const authorization = req.get('authorization') || '';
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();

    if (!token) {
      return res.status(401).json({ error: 'Bearer access token required' });
    }
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'Authentication verifier is not configured' });
    }
    if (!pool) {
      return res.status(503).json({ error: 'Database is not configured' });
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Invalid or expired access token' });
    }

    const roleResult = await pool.query(
      'select role from public.profiles where id = $1',
      [data.user.id]
    );

    // Fail closed if the authenticated user has no provisioned profile.
    if (!roleResult.rows[0]?.role) {
      return res.status(403).json({ error: 'User profile is not provisioned' });
    }

    req.user = data.user;
    req.role = roleResult.rows[0].role;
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
