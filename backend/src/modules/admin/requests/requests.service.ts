import { Injectable } from "@nestjs/common";
import type { RequestStatus } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { fail, FormBody } from "../../../common/http/utils";

const STATUSES: RequestStatus[] = ["NEW", "PROCESSING", "QUOTED", "DONE", "CANCELLED"];

/** Yêu cầu báo giá / thiết kế riêng và tin nhắn liên hệ */
@Injectable()
export class RequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tab?: string) {
    const isContact = tab === "lien-he";
    const [requests, contacts, unread] = await Promise.all([
      isContact ? [] : this.prisma.designRequest.findMany({ orderBy: { createdAt: "desc" }, include: { file: { select: { id: true, originalName: true } } }, take: 200 }),
      isContact ? this.prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 200 }) : [],
      this.prisma.contactMessage.count({ where: { isRead: false } }),
    ]);
    return { requests, contacts, unread };
  }

  async update(id: string, f: FormBody) {
    const status = f.str("status") as RequestStatus;
    if (!STATUSES.includes(status)) fail("Trạng thái không hợp lệ");
    await this.prisma.designRequest.update({ where: { id }, data: { status, adminNote: f.optStr("adminNote") } });
    return { message: "Đã cập nhật yêu cầu" };
  }

  async toggleContactRead(id: string) {
    const m = await this.prisma.contactMessage.findUniqueOrThrow({ where: { id } });
    await this.prisma.contactMessage.update({ where: { id: m.id }, data: { isRead: !m.isRead } });
    return { message: "Đã cập nhật" };
  }

  async deleteContact(id: string) {
    await this.prisma.contactMessage.delete({ where: { id } });
    return { message: "Đã xóa tin nhắn" };
  }
}
