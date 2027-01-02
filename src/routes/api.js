import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { me, listMarketPrices, disabledFinancialFeature } from '../controllers/core.js';
import { marketStatus, requireTradingDay } from '../middleware/trading-hours.js';
import { getXauQuote } from '../services/xau-quote.js';

const router = Router();

router.get('/auth/me', requireAuth, me);
router.get('/users/me', requireAuth, me);
router.get('/profiles/me', requireAuth, me);
router.get('/market/prices', listMarketPrices);
router.get('/market/quote', getXauQuote);
router.get('/market/status', marketStatus);

router.get('/wallets/me', requireAuth, disabledFinancialFeature);
router.post('/deposits', requireAuth, disabledFinancialFeature);
router.post('/withdrawals', requireAuth, disabledFinancialFeature);
// Weekend gate is deliberately before the (still disabled) execution handler.
// Once execution is implemented, every order path must continue to use this guard.
router.post('/orders', requireAuth, requireTradingDay, disabledFinancialFeature);
router.get('/reports', requireAuth, requireRole('OWNER', 'ADMIN'), disabledFinancialFeature);

export default router;
