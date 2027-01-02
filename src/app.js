import { randomUUID } from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import api from './routes/api.js';
import { root, health, ready, databaseCheck } from './controllers/core.js';
import { notFound, errorHandler } from './middleware/errors.js';

export const app = express();

app.disable('x-powered-by');
// Railway terminates TLS and forwards requests through one trusted proxy.
app.set('trust proxy', 1);

app.use((req, res, next) => {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});

app.use(helmet());

const allowedOrigins = new Set(
  env.CORS_ORIGINS.split(',').map(value => value.trim()).filter(Boolean)
);

app.use(cors({
  origin(origin, callback) {
    // Permit server-to-server and same-origin requests without an Origin header.
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  maxAge: 600
}));

app.use(express.json({ limit: '100kb', strict: true }));
app.use(rateLimit({
  windowMs: 60_000,
  limit: env.API_RATE_LIMIT,
  standardHeaders: 'draft-8',
  legacyHeaders: false
}));

app.get('/', root);
app.get('/health', health);
app.get('/ready', ready);
app.get('/api/v1/database-check', databaseCheck);
app.use('/api/v1', api);
app.use(notFound);
app.use(errorHandler);

