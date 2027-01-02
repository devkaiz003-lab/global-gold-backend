import 'dotenv/config';
import { z } from 'zod';
import { normalizeCorsOrigins } from './cors-origins.js';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  DATABASE_URL: z.string().default(''),
  DB_SSL: z.enum(['true', 'false']).default('true'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  SUPABASE_URL: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  SUPABASE_ANON_KEY: z.string().default(''),
  CORS_ORIGINS: z.string().default('').transform((raw, ctx) => {
    try {
      return normalizeCorsOrigins(raw);
    } catch (error) {
      ctx.addIssue({ code: 'custom', message: error.message });
      return z.NEVER;
    }
  }),
  API_RATE_LIMIT: z.coerce.number().int().min(1).max(10000).default(100),
  MARKET_TIMEZONE: z.string().default('Etc/GMT+8')
}).superRefine((value, ctx) => {
  if (value.SUPABASE_URL && !z.string().url().safeParse(value.SUPABASE_URL).success) {
    ctx.addIssue({ code: 'custom', path: ['SUPABASE_URL'], message: 'Must be a valid URL' });
  }
  if (value.DATABASE_URL) {
    let valid = false;
    try {
      const url = new URL(value.DATABASE_URL);
      valid = ['postgres:', 'postgresql:'].includes(url.protocol);
    } catch {
      valid = false;
    }
    if (!valid) ctx.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Must be a valid PostgreSQL connection URL' });
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value.MARKET_TIMEZONE }).format(new Date());
  } catch {
    ctx.addIssue({ code: 'custom', path: ['MARKET_TIMEZONE'], message: 'Must be a valid IANA timezone' });
  }
  if (value.NODE_ENV === 'production') {
    for (const key of ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'CORS_ORIGINS']) {
      if (!value[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'Required in production' });
    }
  }
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ');
  console.error(`Invalid environment configuration: ${details}`);
  process.exit(1);
}

export const env = parsed.data;
