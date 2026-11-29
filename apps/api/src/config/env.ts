import { z } from 'zod';

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    REDIS_URL: z.preprocess(emptyToUndefined, z.string().optional()),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    COOKIE_DOMAIN: z.preprocess(emptyToUndefined, z.string().optional()),
    // Test-only switch so e2e suites are not throttled. Refused in staging/production below.
    // Image storage. `local` writes to disk (development/tests only); `s3` is any S3-compatible bucket
    // (Supabase Storage S3 endpoint, Arvan, MinIO, AWS...).
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
    PUBLIC_API_URL: z.string().default('http://localhost:4000'),
    S3_ENDPOINT: z.preprocess(emptyToUndefined, z.string().optional()),
    S3_REGION: z.string().default('auto'),
    S3_BUCKET: z.preprocess(emptyToUndefined, z.string().optional()),
    S3_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().optional()),
    S3_SECRET_ACCESS_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    S3_PUBLIC_BASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
    S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
    RATE_LIMIT_DISABLED: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  })
  .refine((e) => e.STORAGE_DRIVER === 'local' || (e.S3_ENDPOINT && e.S3_BUCKET && e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY && e.S3_PUBLIC_BASE_URL), {
    message: 'STORAGE_DRIVER=s3 requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and S3_PUBLIC_BASE_URL',
    path: ['STORAGE_DRIVER'],
  })
  .refine((e) => !(e.STORAGE_DRIVER === 'local' && ['production', 'staging'].includes(e.NODE_ENV)), {
    message: 'The local storage driver is for development only; use s3 in staging/production',
    path: ['STORAGE_DRIVER'],
  })
  .refine((e) => !(e.RATE_LIMIT_DISABLED && ['production', 'staging'].includes(e.NODE_ENV)), {
    message: 'RATE_LIMIT_DISABLED cannot be enabled in staging or production',
    path: ['RATE_LIMIT_DISABLED'],
  })
  .refine((e) => e.JWT_SECRET !== e.JWT_REFRESH_SECRET, {
    message: 'JWT_SECRET and JWT_REFRESH_SECRET must be different',
    path: ['JWT_REFRESH_SECRET'],
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validates process.env once. Throws with a readable message so the app fails fast on startup. */
export function getEnv(): Env {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  cached = result.data;
  return cached;
}

export const isProd = () => ['production', 'staging'].includes(getEnv().NODE_ENV);
