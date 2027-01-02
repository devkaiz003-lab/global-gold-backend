import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { me, listMarketPrices, disabledFinancialFeature } from '../controllers/core.js';
import { marketStatus, requireTradingDay } from '../middleware/trading-hours.js';
import { getXauQuote } from '../services/xau-quote.js';
import { adminOverview, adminCustomers, adminActivity } from '../controllers/admin.js';
import {
  ownerOverview, ownerAdmins, ownerUsers, ownerReferrals, ownerAudit,
  createOwnerAdmin, createOwnerUser, updateOwnerAccount
} from '../controllers/owner.js';

const router = Router();

router.get('/auth/me', requireAuth, me);
router.get('/users/me', requireAuth, me);
router.get('/profiles/me', requireAuth, me);
router.get('/market/prices', listMarketPrices);
router.get('/market/quote', getXauQuote);
router.get('/market/status', marketStatus);

const ownerOnly = [requireAuth, requireRole('OWNER')];
const adminOnly = [requireAuth, requireRole('ADMIN')];
router.get('/admin/overview', ...adminOnly, adminOverview);
router.get('/admin/customers', ...adminOnly, adminCustomers);
router.get('/admin/activity', ...adminOnly, adminActivity);
router.get('/owner/overview', ...ownerOnly, ownerOverview);
router.get('/owner/admins', ...ownerOnly, ownerAdmins);
router.post('/owner/admins', ...ownerOnly, createOwnerAdmin);
router.get('/owner/users', ...ownerOnly, ownerUsers);
router.post('/owner/users', ...ownerOnly, createOwnerUser);
router.get('/owner/referrals', ...ownerOnly, ownerReferrals);
router.get('/owner/audit', ...ownerOnly, ownerAudit);
router.patch('/owner/admins/:id', ...ownerOnly, updateOwnerAccount);
router.patch('/owner/users/:id', ...ownerOnly, updateOwnerAccount);

router.get('/wallets/me', requireAuth, disabledFinancialFeature);
router.post('/deposits', requireAuth, disabledFinancialFeature);
router.post('/withdrawals', requireAuth, disabledFinancialFeature);
// Weekend gate is deliberately before the (still disabled) execution handler.
router.post('/orders', requireAuth, requireTradingDay, disabledFinancialFeature);
router.get('/reports', requireAuth, requireRole('OWNER', 'ADMIN'), disabledFinancialFeature);

export default router;
