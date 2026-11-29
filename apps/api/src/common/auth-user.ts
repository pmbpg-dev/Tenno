import { Request } from 'express';
import { Role } from '@prisma/client';

/** Identity derived on the server from the verified token + database. Never from request body/params. */
export interface AuthUser {
  id: string;
  role: Role;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}
