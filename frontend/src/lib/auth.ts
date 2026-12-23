import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@/types/models";
import { apiTry } from "./api";
import { can, type Permission } from "./permissions";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  address: string | null;
  role: Role;
  isActive: boolean;
};

/** Người dùng hiện tại – backend đọc lại từ CSDL mỗi lần nên quyền/trạng thái mới nhất có hiệu lực ngay */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const r = await apiTry<{ user: CurrentUser | null }>("/auth/me");
  return r?.user ?? null;
});

/** Dùng trong trang server: chuyển hướng nếu chưa đăng nhập */
export async function requireUser(next = "/") {
  const user = await getCurrentUser();
  if (!user) redirect(`/dang-nhap?next=${encodeURIComponent(next)}`);
  return user;
}

/** Dùng trong trang quản trị: chặn nếu thiếu quyền (backend vẫn kiểm tra lại ở mọi API) */
export async function requirePermission(perm: Permission) {
  const user = await getCurrentUser();
  if (!user) redirect("/dang-nhap?next=/admin");
  if (!can(user.role, perm)) redirect(perm === "dashboard" ? "/" : "/admin?denied=1");
  return user;
}
