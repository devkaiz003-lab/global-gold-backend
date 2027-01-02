import { randomInt } from 'node:crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { pool } from '../config/database.js';

const CODE_ATTEMPTS = 20;
const PAGE_LIMIT = 100;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
function requiredText(value, max, field) {
  if (typeof value !== 'string') fail(400, `${field} is required`);
  const result = value.trim();
  if (!result || result.length > max) fail(400, `${field} is invalid`);
  return result;
}
function accountInput(body) {
  const displayName = requiredText(body?.displayName, 100, 'displayName');
  const email = requiredText(body?.email, 254, 'email').toLowerCase();
  const temporaryPassword = body?.temporaryPassword;
  if (!emailPattern.test(email)) fail(400, 'Valid email is required');
  if (typeof temporaryPassword !== 'string' || temporaryPassword.length < 12 || temporaryPassword.length > 128) {
    fail(400, 'temporaryPassword must be 12 to 128 characters');
  }
  return { displayName, email, temporaryPassword };
}
function ensureConfigured() {
  if (!pool || !supabaseAdmin) fail(503, 'Owner management is not configured');
}
async function audit(client, req, action, targetId, beforeState, afterState, reason = null) {
  await client.query(
    `insert into public.owner_audit_log
       (actor_user_id, action, target_user_id, before_state, after_state, reason, request_id)
     values ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7)`,
    [req.user.id, action, targetId, beforeState ? JSON.stringify(beforeState) : null,
      afterState ? JSON.stringify(afterState) : null, reason, req.id || null]
  );
}
async function provisionAuthUser(input) {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: input.email,
    password: input.temporaryPassword,
    email_confirm: true,
    user_metadata: { display_name: input.displayName }
  });
  if (error || !data?.user?.id) fail(409, 'Account could not be created');
  return data.user;
}
async function cleanupAuthUser(userId) {
  try { await supabaseAdmin.auth.admin.deleteUser(userId); } catch { /* preserve original failure */ }
}
function mapProfile(row) {
  return {
    id: row.id,
    displayName: row.display_name || '',
    email: row.email || '',
    role: row.role,
    status: row.status,
    referralCode: row.referral_code || null,
    adminName: row.admin_name || null,
    assignedUserCount: Number(row.assigned_user_count || 0),
    createdAt: row.created_at,
    statusReason: row.status_reason || null
  };
}
const profileSelect = `
  select p.id, p.display_name, p.role, p.status, p.created_at, p.status_reason,
         u.email, rc.code as referral_code,
         owner.display_name as admin_name,
         (select count(*) from public.profiles child
           where child.referred_by_admin_id = p.id and child.role = 'CUSTOMER') as assigned_user_count
    from public.profiles p
    left join auth.users u on u.id = p.id
    left join public.admin_referral_codes rc on rc.admin_user_id = p.id
    left join public.profiles owner on owner.id = p.referred_by_admin_id
`;

export async function ownerOverview(req, res, next) {
  try {
    ensureConfigured();
    const result = await pool.query(`
      select count(*) filter (where role='ADMIN')::int as "adminCount",
             count(*) filter (where role='CUSTOMER')::int as "userCount",
             count(*) filter (where status='ACTIVE')::int as "activeCount",
             count(*) filter (where status='SUSPENDED')::int as "suspendedCount"
        from public.profiles where role in ('ADMIN','CUSTOMER')
    `);
    res.json({ data: result.rows[0] });
  } catch (error) { next(error); }
}
export async function ownerAdmins(req, res, next) {
  try {
    ensureConfigured();
    const result = await pool.query(profileSelect + `
      where p.role='ADMIN' order by p.created_at desc limit $1`, [PAGE_LIMIT]);
    res.json({ data: result.rows.map(mapProfile) });
  } catch (error) { next(error); }
}
export async function ownerUsers(req, res, next) {
  try {
    ensureConfigured();
    const result = await pool.query(profileSelect + `
      where p.role='CUSTOMER' order by p.created_at desc limit $1`, [PAGE_LIMIT]);
    res.json({ data: result.rows.map(mapProfile) });
  } catch (error) { next(error); }
}
export async function ownerReferrals(req, res, next) {
  try {
    ensureConfigured();
    const result = await pool.query(`
      select rc.code, rc.status, rc.created_at, p.display_name as admin_name,
             count(child.id)::int as user_count
        from public.admin_referral_codes rc
        join public.profiles p on p.id=rc.admin_user_id
        left join public.profiles child on child.referred_by_admin_id=p.id and child.role='CUSTOMER'
       group by rc.id, p.id
       order by rc.created_at desc limit $1`, [PAGE_LIMIT]);
    res.json({ data: result.rows.map(x => ({
      code: x.code, status: x.status, createdAt: x.created_at,
      adminName: x.admin_name || '', userCount: x.user_count
    })) });
  } catch (error) { next(error); }
}
export async function ownerAudit(req, res, next) {
  try {
    ensureConfigured();
    const result = await pool.query(`
      select a.id, a.action, a.reason, a.created_at,
             actor.display_name as actor_name, target.display_name as target_label
        from public.owner_audit_log a
        join public.profiles actor on actor.id=a.actor_user_id
        left join public.profiles target on target.id=a.target_user_id
       order by a.created_at desc limit $1`, [PAGE_LIMIT]);
    res.json({ data: result.rows.map(x => ({
      id: x.id, action: x.action, summary: x.reason || x.action,
      createdAt: x.created_at, actorName: x.actor_name || '',
      targetLabel: x.target_label || '—'
    })) });
  } catch (error) { next(error); }
}
export async function createOwnerAdmin(req, res, next) {
  let userId;
  try {
    ensureConfigured();
    const input = accountInput(req.body);
    const user = await provisionAuthUser(input);
    userId = user.id;
    const client = await pool.connect();
    let referralCode;
    try {
      await client.query('begin');
      const profile = await client.query(
        `update public.profiles set display_name=$2, role='ADMIN', status='ACTIVE', created_by_owner_id=$3, updated_at=now()
          where id=$1 returning id`, [userId, input.displayName, req.user.id]);
      if (!profile.rowCount) fail(409, 'Profile provisioning failed');
      for (let attempt=0; attempt<CODE_ATTEMPTS; attempt++) {
        const code = 'GM' + String(randomInt(0, 10000)).padStart(4, '0');
        const inserted = await client.query(
          `insert into public.admin_referral_codes(admin_user_id, code)
           values ($1,$2) on conflict do nothing returning code`, [userId, code]);
        if (inserted.rows[0]) { referralCode = inserted.rows[0].code; break; }
      }
      if (!referralCode) fail(409, 'Referral code namespace is temporarily unavailable');
      await audit(client, req, 'ADMIN_CREATED', userId, null,
        { displayName: input.displayName, role: 'ADMIN', status: 'ACTIVE', referralCode });
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally { client.release(); }
    res.status(201).json({ data: { id: userId, displayName: input.displayName, email: input.email, role: 'ADMIN', status: 'ACTIVE', referralCode } });
  } catch (error) {
    if (userId) await cleanupAuthUser(userId);
    next(error);
  }
}
export async function createOwnerUser(req, res, next) {
  let userId;
  try {
    ensureConfigured();
    const input = accountInput(req.body);
    const code = requiredText(req.body?.referralCode, 6, 'referralCode').toUpperCase();
    if (!/^GM\d{4}$/.test(code)) fail(400, 'Referral code is invalid');
    const referral = await pool.query(`
      select rc.admin_user_id from public.admin_referral_codes rc
      join public.profiles admin on admin.id=rc.admin_user_id
      where rc.code=$1 and rc.status='ACTIVE' and admin.status='ACTIVE' and admin.role='ADMIN'`, [code]);
    if (!referral.rows[0]) fail(422, 'Referral code is invalid or inactive');
    const user = await provisionAuthUser(input);
    userId = user.id;
    const client = await pool.connect();
    try {
      await client.query('begin');
      const profile = await client.query(
        `update public.profiles set display_name=$2, role='CUSTOMER', status='ACTIVE',
          referred_by_admin_id=$3, referral_code_used=$4, created_by_owner_id=$5, updated_at=now()
          where id=$1 returning id`,
        [userId, input.displayName, referral.rows[0].admin_user_id, code, req.user.id]);
      if (!profile.rowCount) fail(409, 'Profile provisioning failed');
      await audit(client, req, 'CUSTOMER_CREATED', userId, null,
        { displayName: input.displayName, role: 'CUSTOMER', status: 'ACTIVE', referredByAdminId: referral.rows[0].admin_user_id, referralCode: code });
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally { client.release(); }
    res.status(201).json({ data: { id: userId, displayName: input.displayName, email: input.email, role: 'CUSTOMER', status: 'ACTIVE', referralCode: code } });
  } catch (error) {
    if (userId) await cleanupAuthUser(userId);
    next(error);
  }
}
export async function updateOwnerAccount(req, res, next) {
  const targetId = req.params.id;
  try {
    ensureConfigured();
    const action = req.body?.action;
    const reason = req.body?.reason == null ? null : requiredText(req.body.reason, 500, 'reason');
    if (!['SUSPEND','ACTIVATE','DELETE'].includes(action)) fail(400, 'Unsupported account action');
    if (action !== 'ACTIVATE' && !reason) fail(400, 'A reason is required for suspension or deletion');
    if (targetId === req.user.id) fail(400, 'Owner cannot change their own account status');
    const client = await pool.connect();
    let updated;
    try {
      await client.query('begin');
      const found = await client.query(
        'select id, role, status, status_reason from public.profiles where id=$1 for update', [targetId]);
      const before = found.rows[0];
      const expectedRole = req.path.startsWith('/owner/admins/') ? 'ADMIN' : 'CUSTOMER';
      if (!before || before.role !== expectedRole) fail(404, 'Account not found');
      const status = action === 'ACTIVATE' ? 'ACTIVE' : action === 'SUSPEND' ? 'SUSPENDED' : 'DELETED';
      const result = await client.query(
        `update public.profiles set status=$2, status_reason=$3, status_changed_at=now(), updated_at=now()
          where id=$1 returning id, role, status, status_reason`, [targetId, status, reason]);
      updated = result.rows[0];
      if (before.role === 'ADMIN' && status !== 'ACTIVE') {
        await client.query(`update public.admin_referral_codes set status='DISABLED', disabled_at=now() where admin_user_id=$1 and status='ACTIVE'`, [targetId]);
      } else if (before.role === 'ADMIN' && status === 'ACTIVE') {
        await client.query(`update public.admin_referral_codes set status='ACTIVE', disabled_at=null where admin_user_id=$1`, [targetId]);
      }
      await audit(client, req, 'ACCOUNT_' + action, targetId, before, updated, reason);
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally { client.release(); }
    res.json({ data: mapProfile(updated) });
  } catch (error) { next(error); }
}
