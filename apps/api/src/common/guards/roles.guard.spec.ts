import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { RolesGuard } from './roles.guard';

const ctxFor = (role: Role | undefined, required: Role[] | undefined): [RolesGuard, ExecutionContext] => {
  const reflector = { getAllAndOverride: () => required } as unknown as Reflector;
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { id: 'u1', role } : undefined }) }),
  } as unknown as ExecutionContext;
  return [new RolesGuard(reflector), ctx];
};

describe('RolesGuard', () => {
  it('allows any authenticated user when no roles are required', () => {
    const [guard, ctx] = ctxFor(Role.CUSTOMER, undefined);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows a user whose role is listed', () => {
    const [guard, ctx] = ctxFor(Role.ADMIN, [Role.ADMIN]);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects a customer on an admin endpoint', () => {
    const [guard, ctx] = ctxFor(Role.CUSTOMER, [Role.ADMIN]);
    expect(() => guard.canActivate(ctx)).toThrow();
  });

  it('rejects a customer on a seller endpoint', () => {
    const [guard, ctx] = ctxFor(Role.CUSTOMER, [Role.SELLER]);
    expect(() => guard.canActivate(ctx)).toThrow();
  });

  it('rejects when there is no user on the request', () => {
    const [guard, ctx] = ctxFor(undefined, [Role.SELLER]);
    expect(() => guard.canActivate(ctx)).toThrow();
  });
});
