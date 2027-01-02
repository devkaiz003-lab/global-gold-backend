import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  DATABASE_URL: z.string().default(''),
  DB_SSL: z.enum(['true', 'false']).default('true'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  SUPABASE_URL: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  SUPABASE_ANON_KEY: z.string().default(''),
  CORS_ORIGINS: z.string().default(''),
  API_RATE_LIMIT: z.coerce.number().int().min(1).max(10000).default(100)
}).superRefine((value, ctx) => {
  if (value.SUPABASE_URL && !z.string().url().safeParse(value.SUPABASE_URL).success) {
    ctx.addIssue({ code: 'custom', path: ['SUPABASE_URL'], message: 'Must be a valid URL' });
  }
  if (value.NODE_ENV === 'production') {
    for (const key of ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) {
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
