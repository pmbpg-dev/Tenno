// Runs before every e2e file. Point TEST_DATABASE_URL at a SEPARATE database: these tests wipe all tables.
process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_DISABLED = 'true';
process.env.JWT_SECRET ??= 'test-jwt-secret-test-jwt-secret-1234';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-test-refresh-5678';
process.env.REDIS_URL = '';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://tenno:tenno@localhost:5432/tenno_test';
process.env.STORAGE_DRIVER = 'local';
process.env.LOCAL_UPLOAD_DIR = process.env.LOCAL_UPLOAD_DIR ?? '/tmp/tenno-test-uploads';
