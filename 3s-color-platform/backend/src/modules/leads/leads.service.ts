import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import type { AuthUser } from "../../common/auth/decorators";
import { fail, parse } from "../../common/http/utils";

const phone = z.string().trim().regex(/^[0-9+ ]{9,15}$/, "Số điện thoại không hợp lệ");
const email = z.union([z.string().trim().email("Email không hợp lệ").max(150), z.literal("")]).optional();

const requestSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100),
  phone,
  email,
  service: z.string().trim().min(1).max(100),
  description: z.string().trim().min(10, "Mô tả tối thiểu 10 ký tự").max(3000),
  budget: z.string().trim().max(100).optional(),
  deadline: z.string().trim().max(100).optional(),
  fileId: z.string().max(50).nullish(),
});

const contactSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100),
  phone,
  email,
  message: z.string().trim().min(5, "Nội dung quá ngắn").max(3000),
});

/** Tiếp nhận khách tiềm năng: yêu cầu báo giá / thiết kế riêng / khung chat, tin nhắn liên hệ */
@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async createRequest(body: unknown, user: AuthUser | null) {
    const d = parse(requestSchema, body);
    if (d.fileId) {
      const f = await this.prisma.fileAsset.findFirst({
        where: { id: d.fileId, kind: "CUSTOMER_UPLOAD", OR: [{ uploadedById: null }, ...(user ? [{ uploadedById: user.id }] : [])] },
      });
      if (!f) fail("File đính kèm không hợp lệ");
    }
    const r = await this.prisma.designRequest.create({
      data: { ...d, email: d.email || null, budget: d.budget || null, deadline: d.deadline || null, fileId: d.fileId || null, userId: user?.id },
    });
    return { id: r.id };
  }

  async createContact(body: unknown) {
    const d = parse(contactSchema, body);
    await this.prisma.contactMessage.create({ data: { ...d, email: d.email || null } });
    return { ok: true };
  }
}
