import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { me, listMarketPrices, disabledFinancialFeature } from '../controllers/core.js';

const router = Router();

router.get('/auth/me', requireAuth, me);
router.get('/users/me', requireAuth, me);
router.get('/profiles/me', requireAuth, me);
router.get('/market/prices', listMarketPrices);

router.get('/wallets/me', requireAuth, disabledFinancialFeature);
router.post('/deposits', requireAuth, disabledFinancialFeature);
router.post('/withdrawals', requireAuth, disabledFinancialFeature);
router.post('/orders', requireAuth, disabledFinancialFeature);
router.get('/reports', requireAuth, requireRole('OWNER', 'ADMIN'), disabledFinancialFeature);

export default router;
