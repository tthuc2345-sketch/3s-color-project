import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";

/** Đơn đang phát sinh công nợ: đã xác nhận (không còn chờ báo giá), chưa hủy, khách chưa trả đủ. */
export const DEBT_WHERE: Prisma.OrderWhereInput = {
  status: { notIn: ["PENDING", "CANCELLED"] },
  paymentStatus: { in: ["UNPAID", "PARTIAL"] },
};

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  /** Danh sách đơn còn nợ (kèm số còn lại), cũ nhất trước */
  async debtOrders() {
    const orders = await this.prisma.order.findMany({
      where: DEBT_WHERE,
      orderBy: { createdAt: "asc" },
      select: { id: true, code: true, userId: true, customerName: true, phone: true, email: true, total: true, paidAmount: true, status: true, createdAt: true, dueDate: true },
    });
    return orders.map((o) => ({ ...o, debt: Math.max(0, o.total - o.paidAmount) })).filter((o) => o.debt > 0);
  }

  /** Tiền thực thu (cọc + thanh toán − hoàn tiền) trong khoảng thời gian */
  async cashIn(from: Date, to?: Date) {
    const r = await this.prisma.orderPayment.aggregate({ where: { createdAt: { gte: from, ...(to ? { lt: to } : {}) } }, _sum: { amount: true } });
    return r._sum.amount ?? 0;
  }

  /** Trang Thu tiền & công nợ */
  async debtsPage() {
    const [orders, recent] = await Promise.all([
      this.debtOrders(),
      this.prisma.orderPayment.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { order: { select: { id: true, code: true, customerName: true } }, createdBy: { select: { name: true } } },
      }),
    ]);
    return { orders, recent };
  }
}
