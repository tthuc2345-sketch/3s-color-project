import { Injectable } from "@nestjs/common";
import type { CashType, PaymentMethod } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AuthUser } from "../../../common/auth/decorators";
import { monthKeyVN, monthStartVN, vnd } from "../../../common/domain/format";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "../../../common/domain/inventory";
import { fail, FormBody } from "../../../common/http/utils";

@Injectable()
export class CashbookService {
  constructor(private readonly prisma: PrismaService) {}

  /** Tổng thu (đơn hàng + thu khác), chi, giá vốn vật tư xuất dùng trong [from, to) */
  private async summary(from: Date, to: Date) {
    const range = { gte: from, lt: to };
    const [orderIn, entries, used] = await Promise.all([
      this.prisma.orderPayment.aggregate({ where: { createdAt: range }, _sum: { amount: true } }),
      this.prisma.cashEntry.groupBy({ by: ["type", "category"], where: { date: range }, _sum: { amount: true } }),
      this.prisma.stockMovement.findMany({ where: { type: "OUT", createdAt: range }, select: { quantity: true, unitCost: true } }),
    ]);
    const otherIn = entries.filter((e) => e.type === "INCOME").reduce((n, e) => n + (e._sum.amount ?? 0), 0);
    const expenses = entries
      .filter((e) => e.type === "EXPENSE")
      .map((e) => ({ category: e.category, amount: e._sum.amount ?? 0 }))
      .sort((a, b) => b.amount - a.amount);
    const totalOut = expenses.reduce((n, e) => n + e.amount, 0);
    const orders = orderIn._sum.amount ?? 0;
    return {
      orders,
      otherIn,
      totalIn: orders + otherIn,
      totalOut,
      profit: orders + otherIn - totalOut,
      expenses,
      materialUsed: Math.round(used.reduce((n, u) => n + u.quantity * u.unitCost, 0)),
    };
  }

  /** Sổ thu chi theo tháng: tổng hợp, so sánh tháng trước, xu hướng 6 tháng, sổ cái */
  async month(m?: string, type?: string) {
    const nowKey = monthKeyVN();
    const key = m && /^\d{4}-\d{2}$/.test(m) && m <= nowKey ? m : nowKey;
    const from = monthStartVN(0, key);
    const to = monthStartVN(1, key);
    const filter = type === "in" || type === "out" ? type : "";

    const [cur, prev, trend, payments, entries] = await Promise.all([
      this.summary(from, to),
      this.summary(monthStartVN(-1, key), from),
      Promise.all([-5, -4, -3, -2, -1, 0].map(async (k) => ({ key: monthKeyVN(monthStartVN(k, key)), ...(await this.summary(monthStartVN(k, key), monthStartVN(k + 1, key))) }))),
      filter === "out"
        ? []
        : this.prisma.orderPayment.findMany({ where: { createdAt: { gte: from, lt: to } }, include: { order: { select: { id: true, code: true, customerName: true } } } }),
      this.prisma.cashEntry.findMany({
        where: { date: { gte: from, lt: to }, ...(filter === "in" ? { type: "INCOME" as const } : filter === "out" ? { type: "EXPENSE" as const } : {}) },
        include: { order: { select: { id: true, code: true } }, createdBy: { select: { name: true } }, movement: { select: { supplyId: true } } },
      }),
    ]);
    return { key, nowKey, filter, cur, prev, trend, payments, entries };
  }

  async create(me: AuthUser, f: FormBody) {
    // "kind" dạng "EXPENSE|Vật tư" (một ô chọn gộp loại + hạng mục)
    const [rawType, rawCat] = f.str("kind").split("|");
    const type = (rawType === "INCOME" ? "INCOME" : "EXPENSE") as CashType;
    const category = (rawCat ?? "").trim();
    const list: readonly string[] = type === "INCOME" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!list.includes(category)) fail("Hạng mục không hợp lệ");
    const amount = f.money("amount");
    if (!(amount > 0)) fail("Số tiền phải lớn hơn 0");
    const d = f.str("date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) fail("Ngày không hợp lệ");
    const method: PaymentMethod = f.str("method") === "COD" ? "COD" : "BANK_TRANSFER";
    let orderId: string | null = null;
    const code = f.optStr("orderCode");
    if (code) {
      const o = await this.prisma.order.findUnique({ where: { code: code.toUpperCase() }, select: { id: true } });
      if (!o) fail(`Không tìm thấy đơn hàng ${code}`);
      orderId = o!.id;
    }
    await this.prisma.cashEntry.create({
      data: { type, category, amount, date: new Date(`${d}T12:00:00+07:00`), method, note: f.optStr("note"), orderId, createdById: me.id },
    });
    return { message: `Đã ghi ${type === "INCOME" ? "khoản thu" : "khoản chi"} ${vnd(amount)}` };
  }

  async remove(id: string) {
    const e = await this.prisma.cashEntry.delete({ where: { id } });
    return { message: `Đã xóa ${e.type === "INCOME" ? "khoản thu" : "khoản chi"} ${vnd(e.amount)}` };
  }
}
