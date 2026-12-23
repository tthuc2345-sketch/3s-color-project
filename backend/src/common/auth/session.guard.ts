import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PrismaService } from "../../prisma/prisma.service";
import { can, type Permission } from "../domain/permissions";
import { AUTH_KEY, PERMISSION_KEY, type AuthUser } from "./decorators";
import { SESSION_COOKIE, verifySession } from "./session";

/**
 * Guard toàn cục:
 * 1. Đọc cookie phiên, nạp lại người dùng từ CSDL (quyền / trạng thái khóa có hiệu lực ngay).
 * 2. Chặn request nếu endpoint yêu cầu đăng nhập (@Auth) hoặc quyền (@RequirePermission).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    req.user = await this.loadUser(req.cookies?.[SESSION_COOKIE]);

    const targets = [ctx.getHandler(), ctx.getClass()];
    const perm = this.reflector.getAllAndOverride<Permission | undefined>(PERMISSION_KEY, targets);
    const needAuth = this.reflector.getAllAndOverride<boolean | undefined>(AUTH_KEY, targets);

    if ((needAuth || perm) && !req.user) throw new UnauthorizedException("Vui lòng đăng nhập");
    if (perm && !can(req.user.role, perm)) throw new ForbiddenException("Bạn không có quyền thực hiện chức năng này");
    return true;
  }

  private async loadUser(token?: string): Promise<AuthUser | null> {
    const session = await verifySession(token);
    if (!session) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: session.sub },
      select: { id: true, email: true, name: true, phone: true, address: true, role: true, isActive: true },
    });
    return user && user.isActive ? user : null;
  }
}
