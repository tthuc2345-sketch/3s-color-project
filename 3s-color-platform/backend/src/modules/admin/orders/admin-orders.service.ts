import { Injectable, NotFoundException } from "@nestjs/common";
import type { OrderStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AuthUser } from "../../../common/auth/decorators";
import { can } from "../../../common/domain/permissions";
import { OPEN_STATUSES, ORDER_STATUS, remaining, startOfTodayVN, vnd } from "../../../common/domain/format";
import { fail, FormBody } from "../../../common/http/utils";
import { MAX_UPLOAD_BYTES, originalName, StorageService } from "../../../storage/storage.service";
import { DEBT_WHERE } from "../finance/finance.service";

export type OrderListQuery = { q?: string; status?: string; pay?: string; due?: string; staff?: string; page?: string };

const PAY_FILTER: Record<string, Prisma.OrderWhereInput> = {
  debt: DEBT_WHERE,
  UNPAID: { paymentStatus: "UNPAID" },
  PARTIAL: { paymentStatus: "PARTIAL" },
  PAID: { paymentStatus: "PAID" },
};

const PAGE_SIZE = 20;

/** Quản lý đơn hàng: danh sách, chi tiết, tiến độ, thu tiền, hoàn tiền, bàn giao file */
@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async list(me: AuthUser, sp: OrderListQuery) {
    const status = sp.status && sp.status in ORDER_STATUS ? (sp.status as OrderStatus) : undefined;
    const page = Math.max(1, Number(sp.page) || 1);
    const today = startOfTodayVN();
    const tomorrow = new Date(today.getTime() + 86400000);
    const where: Prisma.OrderWhereInput = {
      AND: [
        status ? { status } : {},
        sp.pay && PAY_FILTER[sp.pay] && can(me.role, "finance") ? PAY_FILTER[sp.pay] : {},
        sp.due === "overdue" ? { dueDate: { lt: today }, status: { in: OPEN_STATUSES } } : {},
        sp.due === "today" ? { dueDate: { gte: today, lt: tomorrow }, status: { in: OPEN_STATUSES } } : {},
        sp.staff === "me" ? { assigneeId: me.id } : sp.staff === "none" ? { assigneeId: null, status: { in: OPEN_STATUSES } } : sp.staff ? { assigneeId: sp.staff } : {},
        sp.q
          ? {
              OR: [
                { code: { contains: sp.q, mode: "insensitive" } },
                { customerName: { contains: sp.q, mode: "insensitive" } },
                { phone: { contains: sp.q } },
                { email: { contains: sp.q, mode: "insensitive" } },
                { items: { some: { productName: { contains: sp.q, mode: "insensitive" } } } },
              ],
            }
          : {},
      ],
    };
    const [orders, total, byStatus, staff] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { items: { select: { productName: true, materialName: true, width: true, height: true, quantity: true } }, assignee: { select: { name: true } } },
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({ by: ["status"], _count: true }),
      this.activeStaff(),
    ]);
    return {
      orders,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      byStatus: byStatus.map((b) => ({ status: b.status, count: b._count })),
      staff,
    };
  }

  private activeStaff() {
    return this.prisma.user.findMany({ where: { role: { not: "CUSTOMER" }, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  }

  async detail(me: AuthUser, id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        items: { include: { upload: { select: { id: true, originalName: true } } } },
        logs: { orderBy: { createdAt: "desc" } },
        payments: { orderBy: { createdAt: "desc" }, include: { createdBy: { select: { name: true } } } },
      },
    });
    if (!order) throw new NotFoundException("Không tìm thấy đơn hàng");
    const seeCost = can(me.role, "accounting");
    const canStock = can(me.role, "inventory");
    const [usedMaterials, orderExpenses, supplies, grants, staff, history] = await Promise.all([
      seeCost || canStock
        ? this.prisma.stockMovement.findMany({ where: { orderId: id, type: "OUT" }, include: { supply: { select: { name: true, unit: true } } }, orderBy: { createdAt: "asc" } })
        : [],
      seeCost ? this.prisma.cashEntry.findMany({ where: { orderId: id }, orderBy: { date: "asc" } }) : [],
      canStock
        ? this.prisma.supply.findMany({ where: { isActive: true, quantity: { gt: 0 } }, orderBy: [{ group: "asc" }, { name: "asc" }], select: { id: true, name: true, unit: true, quantity: true } })
        : [],
      this.prisma.downloadGrant.findMany({ where: { orderId: id }, include: { file: { select: { id: true, originalName: true, kind: true, size: true } } } }),
      this.activeStaff(),
      this.prisma.order.findMany({ where: { userId: order.userId, NOT: { id } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, code: true, total: true, status: true, createdAt: true } }),
    ]);
    const materialCost = Math.round(usedMaterials.reduce((n, m) => n + m.quantity * m.unitCost, 0));
    const otherCost = orderExpenses.reduce((n, e) => n + (e.type === "EXPENSE" ? e.amount : -e.amount), 0);
    return {
      order,
      usedMaterials: seeCost ? usedMaterials : usedMaterials.map((m) => ({ ...m, unitCost: 0 })),
      orderExpenses,
      supplies,
      grants,
      staff,
      history,
      materialCost: seeCost ? materialCost : 0,
      otherCost,
    };
  }

  async updateStatus(id: string, f: FormBody) {
    const status = f.str("status") as OrderStatus;
    if (!(status in ORDER_STATUS)) fail("Trạng thái không hợp lệ");
    await this.prisma.order.update({ where: { id }, data: { status, logs: { create: { status, note: f.optStr("note") } } } });
    return { message: "Đã cập nhật tiến độ" };
  }

  /** Hạn giao hàng + nhân viên phụ trách */
  async updateInfo(id: string, f: FormBody) {
    const due = f.str("dueDate");
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) fail("Ngày giao không hợp lệ");
    const assigneeId = f.optStr("assigneeId");
    if (assigneeId) {
      const staff = await this.prisma.user.findFirst({ where: { id: assigneeId, isActive: true, role: { not: "CUSTOMER" } } });
      if (!staff) fail("Nhân viên phụ trách không hợp lệ");
    }
    await this.prisma.order.update({ where: { id }, data: { dueDate: due ? new Date(`${due}T23:59:00+07:00`) : null, assigneeId } });
    return { message: "Đã lưu hạn giao & người phụ trách" };
  }

  /** Cấp quyền tải các file nguồn mẫu thuộc sản phẩm trong đơn */
  private async grantOrderFiles(orderId: string) {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    const productIds = order.items.map((i) => i.productId).filter(Boolean) as string[];
    const files = await this.prisma.fileAsset.findMany({ where: { productId: { in: productIds }, kind: "TEMPLATE_SOURCE" } });
    for (const file of files) {
      await this.prisma.downloadGrant.upsert({
        where: { userId_fileId: { userId: order.userId, fileId: file.id } },
        create: { userId: order.userId, fileId: file.id, orderId },
        update: {},
      });
    }
    return files.length;
  }

  /** Ghi nhận một lần thu tiền: đặt cọc, thanh toán thêm, hoặc thu đủ phần còn lại */
  async recordPayment(me: AuthUser, id: string, f: FormBody) {
    const method: PaymentMethod = f.str("method") === "BANK_TRANSFER" ? "BANK_TRANSFER" : "COD";
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id } });
    if (order.status === "CANCELLED" || order.paymentStatus === "REFUNDED") fail("Đơn đã hủy hoặc đã hoàn tiền, không thể thu thêm");
    const left = remaining(order);
    const amount = f.str("full") === "1" ? left : f.int("amount");
    if (amount <= 0) fail(left === 0 ? "Đơn này đã thanh toán đủ" : "Số tiền phải lớn hơn 0");
    if (amount > left) fail(`Số tiền vượt quá số khách còn nợ (${vnd(left)})`);
    const paid = order.paidAmount + amount;
    const paymentStatus: PaymentStatus = paid >= order.total ? "PAID" : "PARTIAL";
    const note = f.optStr("note") ?? (order.paidAmount === 0 ? (paymentStatus === "PAID" ? "Thanh toán đủ" : "Đặt cọc") : "Thanh toán thêm");
    const changed = await this.prisma.$transaction(async (tx) => {
      // chống ghi trùng khi 2 người bấm cùng lúc
      const r = await tx.order.updateMany({ where: { id, paidAmount: order.paidAmount }, data: { paidAmount: paid, paymentStatus } });
      if (r.count === 0) return false;
      await tx.orderPayment.create({ data: { orderId: id, amount, method, note, createdById: me.id } });
      if (order.status === "PENDING") {
        await tx.order.update({ where: { id }, data: { status: "CONFIRMED", logs: { create: { status: "CONFIRMED", note: `Đã nhận ${note.toLowerCase()}` } } } });
      }
      return true;
    });
    if (!changed) fail("Đơn vừa được người khác cập nhật, vui lòng thử lại");
    let extra = "";
    if (paymentStatus === "PAID") {
      const n = await this.grantOrderFiles(id);
      if (n) extra = ` và cấp quyền tải ${n} file mẫu`;
    }
    return { message: `Đã ghi nhận thu ${vnd(amount)}${extra}` };
  }

  /** Xóa một lần thu ghi nhầm */
  async deletePayment(pid: string) {
    const p = await this.prisma.orderPayment.findUniqueOrThrow({ where: { id: pid }, include: { order: true } });
    if (p.amount < 0 || p.order.paymentStatus === "REFUNDED") fail("Không thể xóa sau khi đã hoàn tiền");
    const paid = Math.max(0, p.order.paidAmount - p.amount);
    const paymentStatus: PaymentStatus = paid <= 0 ? "UNPAID" : paid >= p.order.total ? "PAID" : "PARTIAL";
    await this.prisma.$transaction([
      this.prisma.orderPayment.delete({ where: { id: pid } }),
      this.prisma.order.update({ where: { id: p.orderId }, data: { paidAmount: paid, paymentStatus } }),
    ]);
    return { message: `Đã xóa khoản thu ${vnd(p.amount)}`, orderId: p.orderId };
  }

  /** Hoàn lại toàn bộ tiền khách đã trả */
  async refund(me: AuthUser, id: string, f: FormBody) {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id } });
    if (order.paidAmount <= 0) fail("Đơn chưa có khoản thu nào để hoàn");
    const reason = f.optStr("reason");
    await this.prisma.$transaction([
      this.prisma.orderPayment.create({
        data: { orderId: id, amount: -order.paidAmount, method: order.paymentMethod, note: `Hoàn tiền${reason ? `: ${reason}` : ""}`, createdById: me.id },
      }),
      this.prisma.order.update({ where: { id }, data: { paidAmount: 0, paymentStatus: "REFUNDED" } }),
    ]);
    return { message: `Đã ghi nhận hoàn ${vnd(order.paidAmount)}` };
  }

  async grantFiles(id: string) {
    const n = await this.grantOrderFiles(id);
    if (!n) fail("Đơn hàng không có file mẫu");
    return { message: `Đã cấp quyền tải ${n} file` };
  }

  /** Gửi file thiết kế / file in cho khách (khách tải trong trang đơn hàng) */
  async uploadDelivery(me: AuthUser, id: string, f: FormBody) {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id } });
    const list = f.files("files");
    if (!list.length) fail("Chưa chọn file");
    for (const file of list) {
      const name = originalName(file);
      if (!this.storage.allowedPrivate(name) || file.size > MAX_UPLOAD_BYTES) fail(`File ${name} không hợp lệ`);
    }
    for (const file of list) {
      const key = await this.storage.savePrivate(file);
      const asset = await this.prisma.fileAsset.create({
        data: { kind: "DELIVERY", storageKey: key, originalName: originalName(file), mimeType: file.mimetype || "application/octet-stream", size: file.size, uploadedById: me.id },
      });
      await this.prisma.downloadGrant.create({ data: { userId: order.userId, fileId: asset.id, orderId: id } });
    }
    return { message: "Đã gửi file cho khách hàng" };
  }

  async revokeGrant(grantId: string) {
    const g = await this.prisma.downloadGrant.delete({ where: { id: grantId } });
    return { message: "Đã thu hồi quyền tải", orderId: g.orderId };
  }
}
