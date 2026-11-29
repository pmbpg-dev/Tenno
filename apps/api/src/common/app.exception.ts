import { HttpException } from '@nestjs/common';

/** Every intentional API error goes through this so the response shape is always {success,message,code,details}. */
export class AppException extends HttpException {
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super({ code, message, details }, status);
  }
}
