import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { fail, parse } from "../../common/http/utils";
import { hashPassword, passwordRule, verifyPassword } from "../auth/auth.service";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^([0-9+ ]{9,15})?$/, "Số điện thoại không hợp lệ").optional(),
  address: z.string().trim().max(300).optional(),
  currentPassword: z.string().max(100).optional(),
  newPassword: z.string().max(100).optional(),
});

@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cập nhật hồ sơ và (tuỳ chọn) đổi mật khẩu */
  async updateProfile(userId: string, body: unknown) {
    const d = parse(profileSchema, body);
    const data: { name: string; phone: string | null; address: string | null; passwordHash?: string } = {
      name: d.name,
      phone: d.phone || null,
      address: d.address || null,
    };
    if (d.newPassword) {
      if (!passwordRule(d.newPassword)) fail("Mật khẩu mới tối thiểu 8 ký tự, gồm chữ và số");
      const row = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      if (!d.currentPassword || !(await verifyPassword(d.currentPassword, row.passwordHash))) fail("Mật khẩu hiện tại không đúng");
      data.passwordHash = await hashPassword(d.newPassword);
    }
    await this.prisma.user.update({ where: { id: userId }, data });
    return { ok: true };
  }
}
