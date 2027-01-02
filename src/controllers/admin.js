import { pool } from '../config/database.js';

function unavailable() {
  const error = new Error('Admin dashboard is not configured');
  error.status = 503;
  throw error;
}
function ensureDatabase() { if (!pool) unavailable(); }

export async function adminOverview(req, res, next) {
  try {
    ensureDatabase();
    const result = await pool.query(`
      select p.display_name,
             rc.code as referral_code,
             count(c.id)::int as customer_count,
             count(c.id) filter (where c.status='ACTIVE')::int as active_count,
             count(c.id) filter (where c.status='SUSPENDED')::int as suspended_count
        from public.profiles p
        left join public.admin_referral_codes rc on rc.admin_user_id=p.id
        left join public.profiles c on c.referred_by_admin_id=p.id and c.role='CUSTOMER'
       where p.id=$1 and p.role='ADMIN' and p.status='ACTIVE'
       group by p.id, rc.code`, [req.user.id]);
    if (!result.rows[0]) return res.status(403).json({ error: 'Active administrator account required' });
    const row = result.rows[0];
    res.set('Cache-Control', 'no-store');
    res.json({ data: {
      displayName: row.display_name || '',
      referralCode: row.referral_code || null,
      customerCount: row.customer_count,
      activeCount: row.active_count,
      suspendedCount: row.suspended_count
    }});
  } catch (error) { next(error); }
}

export async function adminCustomers(req, res, next) {
  try {
    ensureDatabase();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    if (status && !['ACTIVE', 'SUSPENDED', 'DELETED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid customer status filter' });
    }
    const result = await pool.query(`
      select p.id, p.display_name, u.email, p.status, p.created_at
        from public.profiles p
        left join auth.users u on u.id=p.id
       where p.role='CUSTOMER'
         and p.referred_by_admin_id=$1
         and ($2='' or p.status::text=$2)
         and ($3='' or p.display_name ilike '%' || $3 || '%' or u.email ilike '%' || $3 || '%')
       order by p.created_at desc
       limit 100`, [req.user.id, status, search]);
    res.set('Cache-Control', 'no-store');
    res.json({ data: result.rows.map(row => ({
      id: row.id, displayName: row.display_name || '',
      email: row.email || '', status: row.status, createdAt: row.created_at
    }))});
  } catch (error) { next(error); }
}

export async function adminActivity(req, res, next) {
  try {
    ensureDatabase();
    const result = await pool.query(`
      select id, action, entity_type, entity_id, metadata, created_at
        from public.audit_logs
       where actor_id=$1
       order by created_at desc
       limit 100`, [req.user.id]);
    res.set('Cache-Control', 'no-store');
    res.json({ data: result.rows.map(row => ({
      id: row.id, action: row.action,
      summary: row.entity_type + (row.metadata?.summary ? ': ' + String(row.metadata.summary).slice(0, 160) : ''),
      createdAt: row.created_at
    }))});
  } catch (error) { next(error); }
}
