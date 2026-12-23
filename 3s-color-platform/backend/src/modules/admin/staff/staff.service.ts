import { Injectable } from "@nestjs/common";
import type { Role } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AuthUser } from "../../../common/auth/decorators";
import { ROLE_LABEL } from "../../../common/domain/permissions";
import { fail, FormBody } from "../../../common/http/utils";
import { hashPassword, passwordRule } from "../../auth/auth.service";

const ROLES = Object.keys(ROLE_LABEL) as Role[];
const publicUser = { id: true, email: true, name: true, phone: true, role: true, isActive: true, createdAt: true } as const;

/** Nhân viên & phân quyền */
@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q?: string) {
    const [staff, found] = await Promise.all([
      this.prisma.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: { createdAt: "asc" }, select: publicUser }),
      q ? this.prisma.user.findMany({ where: { role: "CUSTOMER", email: { contains: q, mode: "insensitive" } }, take: 10, select: publicUser }) : [],
    ]);
    return { staff, found };
  }

  async setRole(me: AuthUser, id: string, f: FormBody) {
    const role = f.str("role") as Role;
    if (!ROLES.includes(role)) fail("Vai trò không hợp lệ");
    if (id === me.id) fail("Không thể tự thay đổi quyền của chính mình");
    const target = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (target.role === "ADMIN" && role !== "ADMIN" && (await this.prisma.user.count({ where: { role: "ADMIN", isActive: true } })) <= 1) {
      fail("Phải còn ít nhất 1 quản trị viên");
    }
    await this.prisma.user.update({ where: { id }, data: { role } });
    return { message: "Đã cập nhật quyền" };
  }

  async create(f: FormBody) {
    const email = f.str("email").toLowerCase();
    const password = f.str("password");
    const role = f.str("role") as Role;
    if (!/^\S+@\S+\.\S+$/.test(email)) fail("Email không hợp lệ");
    if (!passwordRule(password)) fail("Mật khẩu tối thiểu 8 ký tự, gồm chữ và số");
    if (!ROLES.includes(role) || role === "CUSTOMER") fail("Vai trò không hợp lệ");
    if (await this.prisma.user.findUnique({ where: { email } })) fail("Email đã tồn tại");
    await this.prisma.user.create({ data: { email, name: f.str("name") || email, role, passwordHash: await hashPassword(password) } });
    return { message: "Đã tạo tài khoản quản trị" };
  }
}
