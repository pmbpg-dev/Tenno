import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { AppException } from '../app.exception';

export const CSRF_HEADER = 'x-tenno-csrf';

/**
 * CSRF defence for cookie-authenticated endpoints (refresh, logout).
 * A cross-site page cannot add a custom header without passing our CORS preflight,
 * so requiring it blocks forged requests. Combined with SameSite cookies.
 */
@Injectable()
export class CsrfHeaderGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (req.headers[CSRF_HEADER] !== '1') {
      throw new AppException(403, 'CSRF_REJECTED', 'Missing required request header');
    }
    return true;
  }
}
