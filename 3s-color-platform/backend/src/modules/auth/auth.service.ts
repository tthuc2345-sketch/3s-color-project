import { HttpStatus, Injectable } from "@nestjs/common";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { signSession } from "../../common/auth/session";
import { isStaff } from "../../common/domain/permissions";
import { fail, parse } from "../../common/http/utils";

export const passwordRule = (pw: string) => pw.length >= 8 && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw);
export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(100) });

const registerSchema = z.object({
  name: z.string().trim().min(2, "Họ tên quá ngắn").max(100),
  phone: z.string().trim().regex(/^[0-9+ ]{9,15}$/, "Số điện thoại không hợp lệ"),
  email: z.string().trim().toLowerCase().email("Email không hợp lệ").max(150),
  password: z
    .string()
    .min(8, "Mật khẩu tối thiểu 8 ký tự")
    .max(100)
    .regex(/[A-Za-z]/, "Mật khẩu cần có chữ cái")
    .regex(/[0-9]/, "Mật khẩu cần có chữ số"),
});

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  /** Trả về token phiên nếu đúng email/mật khẩu */
  async login(body: unknown) {
    const r = loginSchema.safeParse(body ?? {});
    if (!r.success) return fail("Email hoặc mật khẩu không đúng", HttpStatus.UNAUTHORIZED);
    const user = await this.prisma.user.findUnique({ where: { email: r.data.email } });
    if (!user || !(await verifyPassword(r.data.password, user.passwordHash))) return fail("Email hoặc mật khẩu không đúng", HttpStatus.UNAUTHORIZED);
    if (!user.isActive) return fail("Tài khoản đã bị khóa", HttpStatus.FORBIDDEN);
    return { token: await signSession({ sub: user.id, role: user.role, name: user.name }), staff: isStaff(user.role) };
  }

  async register(body: unknown) {
    const { name, phone, email, password } = parse(registerSchema, body);
    if (await this.prisma.user.findUnique({ where: { email } })) return fail("Email đã được sử dụng");
    const user = await this.prisma.user.create({ data: { name, phone, email, passwordHash: await hashPassword(password) } });
    return { token: await signSession({ sub: user.id, role: user.role, name: user.name }), staff: false };
  }
}
