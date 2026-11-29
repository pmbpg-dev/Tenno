import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from './auth';

const valid = { name: 'سارا', phone: '۰۹۱۲۱۲۳۴۵۶۷', email: '', password: 'longenough1', role: 'CUSTOMER' as const };

describe('registerSchema', () => {
  it('accepts Persian digits in the phone number', () => expect(registerSchema.safeParse(valid).success).toBe(true));
  it('rejects a bad phone, short password and bad email', () => {
    expect(registerSchema.safeParse({ ...valid, phone: '12345' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
  });
  it('cannot register as an admin', () => expect(registerSchema.safeParse({ ...valid, role: 'ADMIN' }).success).toBe(false));
});

describe('loginSchema', () => {
  it('requires both fields', () => {
    expect(loginSchema.safeParse({ identifier: '', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: '09121234567', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: '09121234567', password: 'x' }).success).toBe(true);
  });
});
