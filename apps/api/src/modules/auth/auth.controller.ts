import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AppException } from '../../common/app.exception';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CsrfHeaderGuard } from '../../common/guards/csrf-header.guard';
import { getEnv, isProd } from '../../config/env';
import { AuthResult, AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const COOKIE_NAME = 'tenno_rt';
const COOKIE_PATH = '/api/v1/auth';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.register(dto, req.headers['user-agent']));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(dto, req.headers['user-agent']));
  }

  @Public()
  @UseGuards(CsrfHeaderGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (!token) throw new AppException(401, 'INVALID_REFRESH_TOKEN', 'Session is no longer valid');
    try {
      return this.respond(res, await this.auth.refresh(token, req.headers['user-agent']));
    } catch (err) {
      this.clearCookie(res);
      throw err;
    }
  }

  @Public()
  @UseGuards(CsrfHeaderGuard)
  @HttpCode(204)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.cookies?.[COOKIE_NAME] as string | undefined);
    this.clearCookie(res);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  /** The refresh token only travels in an HttpOnly cookie; the access token is returned in the body and kept in memory by the client. */
  private respond(res: Response, result: AuthResult) {
    const env = getEnv();
    res.cookie(COOKIE_NAME, result.refreshToken, {
      httpOnly: true,
      secure: isProd() || env.COOKIE_SAMESITE === 'none',
      sameSite: env.COOKIE_SAMESITE,
      domain: env.COOKIE_DOMAIN,
      path: COOKIE_PATH,
      maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
    });
    return { user: result.user, accessToken: result.accessToken };
  }

  private clearCookie(res: Response): void {
    const env = getEnv();
    res.clearCookie(COOKIE_NAME, { path: COOKIE_PATH, domain: env.COOKIE_DOMAIN });
  }
}
