import { Body, Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { CurrentUser, type AuthUser } from "../../common/auth/decorators";
import { cookieOptions, SESSION_COOKIE } from "../../common/auth/session";
import { rateLimit } from "../../common/http/utils";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** POST /api/auth/login – đăng nhập, đặt cookie phiên httpOnly */
  @Post("login")
  @HttpCode(200)
  async login(@Req() req: Request, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    rateLimit(req, "login", 10, 10 * 60 * 1000, "Đăng nhập sai quá nhiều lần, thử lại sau 10 phút");
    const { token, staff } = await this.auth.login(body);
    res.cookie(SESSION_COOKIE, token, cookieOptions());
    return { ok: true, staff };
  }

  /** POST /api/auth/register – đăng ký tài khoản khách hàng */
  @Post("register")
  async register(@Req() req: Request, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    rateLimit(req, "register", 10, 60 * 60 * 1000, "Bạn thao tác quá nhanh, vui lòng thử lại sau");
    const { token, staff } = await this.auth.register(body);
    res.cookie(SESSION_COOKIE, token, cookieOptions());
    return { ok: true, staff };
  }

  /** POST /api/auth/logout */
  @Post("logout")
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  }

  /** GET /api/auth/me – người dùng hiện tại (null nếu chưa đăng nhập) */
  @Get("me")
  me(@CurrentUser() user: AuthUser | null) {
    return { user };
  }
}
