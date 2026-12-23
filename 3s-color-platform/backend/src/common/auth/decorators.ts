import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Role } from "@prisma/client";
import type { Permission } from "../domain/permissions";

export const AUTH_KEY = "auth:required";
export const PERMISSION_KEY = "auth:permission";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  address: string | null;
  role: Role;
  isActive: boolean;
};

/** Bắt buộc đăng nhập */
export const Auth = () => SetMetadata(AUTH_KEY, true);

/** Bắt buộc đăng nhập và có quyền nghiệp vụ tương ứng (ma trận quyền trong domain/permissions.ts) */
export const RequirePermission = (perm: Permission) => SetMetadata(PERMISSION_KEY, perm);

/** Người dùng hiện tại (null nếu chưa đăng nhập) */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser | null => {
  return ctx.switchToHttp().getRequest().user ?? null;
});
