import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AuthUser } from "../../../common/auth/decorators";
import { can } from "../../../common/domain/permissions";
import { vnd } from "../../../common/domain/format";
import { parseQty, qtyVN, SUPPLY_GROUPS, SUPPLY_UNITS } from "../../../common/domain/inventory";
import { fail, FormBody } from "../../../common/http/utils";

export type SupplyQuery = { q?: string; group?: string; low?: string; all?: string };

/** Nhân viên kho chỉ thấy số lượng; giá trị tiền chỉ dành cho người có quyền tài chính / kế toán */
const seesValue = (u: AuthUser) => can(u.role, "accounting") || can(u.role, "finance");

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(me: AuthUser, sp: SupplyQuery) {
    const where: Prisma.SupplyWhereInput = {
      ...(sp.all ? {} : { isActive: true }),
      ...(sp.group && SUPPLY_GROUPS.includes(sp.group as never) ? { group: sp.group } : {}),
      ...(sp.q
        ? { OR: [{ name: { contains: sp.q, mode: "insensitive" } }, { sku: { contains: sp.q, mode: "insensitive" } }, { supplier: { contains: sp.q, mode: "insensitive" } }] }
        : {}),
    };
    const [all, recent] = await Promise.all([
      this.prisma.supply.findMany({ where, orderBy: [{ group: "asc" }, { name: "asc" }] }),
      this.prisma.stockMovement.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { supply: { select: { id: true, name: true, unit: true } }, order: { select: { code: true } } },
      }),
    ]);
    const show = seesValue(me);
    return {
      showValue: show,
      supplies: all.map((s) => (show ? s : { ...s, costPrice: 0 })),
      recent: recent.map((m) => (show ? m : { ...m, unitCost: 0 })),
    };
  }

  async detail(me: AuthUser, id: string) {
    const s = await this.prisma.supply.findUnique({
      where: { id },
      include: {
        movements: {
          orderBy: { createdAt: "desc" },
          take: 100,
          include: { order: { select: { id: true, code: true } }, createdBy: { select: { name: true } }, cashEntry: { select: { amount: true } } },
        },
      },
    });
    if (!s) throw new NotFoundException("Không tìm thấy vật tư");
    // đơn đang sản xuất để chọn nhanh khi xuất kho
    const openOrders = await this.prisma.order.findMany({
      where: { status: { in: ["CONFIRMED", "DESIGNING", "PROOFING", "PRINTING", "FINISHING"] } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { code: true, customerName: true },
    });
    const show = seesValue(me);
    const supply = show ? s : { ...s, costPrice: 0, movements: s.movements.map((m) => ({ ...m, unitCost: 0, cashEntry: null })) };
    return { showValue: show, supply, openOrders };
  }

  private async findOrderId(code: string | null) {
    if (!code) return null;
    const o = await this.prisma.order.findUnique({ where: { code: code.toUpperCase() }, select: { id: true } });
    if (!o) fail(`Không tìm thấy đơn hàng ${code}`);
    return o!.id;
  }

  /** Thêm mới (kèm tồn đầu kỳ) hoặc sửa thông tin vật tư */
  async save(me: AuthUser, id: string | null, f: FormBody) {
    const name = f.str("name");
    const group = f.str("group");
    const unit = f.str("unit");
    const minQuantity = parseQty(f.raw("minQuantity") || 0);
    if (name.length < 2) fail("Tên vật tư tối thiểu 2 ký tự");
    if (!SUPPLY_GROUPS.includes(group as never)) fail("Nhóm vật tư không hợp lệ");
    if (!SUPPLY_UNITS.includes(unit as never)) fail("Đơn vị tính không hợp lệ");
    if (!(minQuantity >= 0)) fail("Mức tồn tối thiểu không hợp lệ");
    const sku = f.optStr("sku")?.toUpperCase() ?? null;
    if (sku && (await this.prisma.supply.findFirst({ where: { sku, NOT: id ? { id } : undefined } }))) fail(`Mã ${sku} đã tồn tại`);
    const data = { name, sku, group, unit, minQuantity, supplier: f.optStr("supplier"), note: f.optStr("note") };

    if (id) {
      await this.prisma.supply.update({ where: { id }, data: { ...data, isActive: f.bool("isActive") } });
      return { message: "Đã lưu thông tin vật tư", id };
    }
    const qty = parseQty(f.raw("quantity") || 0);
    const cost = f.money("costPrice") || 0;
    if (!(qty >= 0) || !(cost >= 0)) fail("Tồn đầu kỳ hoặc giá vốn không hợp lệ");
    const s = await this.prisma.supply.create({
      data: {
        ...data,
        quantity: qty,
        costPrice: cost,
        movements: qty > 0 ? { create: { type: "ADJUST", quantity: qty, unitCost: cost, balanceAfter: qty, note: "Tồn đầu kỳ", createdById: me.id } } : undefined,
      },
    });
    return { message: "Đã thêm vật tư mới", id: s.id };
  }

  /** Nhập kho: tăng tồn, tính lại giá vốn bình quân gia quyền, (tuỳ chọn) ghi một khoản chi vào sổ */
  async stockIn(me: AuthUser, id: string, f: FormBody) {
    const qty = parseQty(f.raw("quantity"));
    const unitCost = f.money("unitCost");
    if (!(qty > 0)) fail("Số lượng nhập phải lớn hơn 0");
    if (!(unitCost >= 0)) fail("Đơn giá nhập không hợp lệ");
    const recordExpense = f.bool("recordExpense");
    const supplier = f.optStr("supplier");
    const total = Math.round(qty * unitCost);

    const s = await this.prisma.$transaction(async (tx) => {
      const cur = await tx.supply.findUniqueOrThrow({ where: { id } });
      const newQty = Math.round((cur.quantity + qty) * 100) / 100;
      const avg = cur.quantity > 0 ? Math.round((cur.quantity * cur.costPrice + qty * unitCost) / newQty) : unitCost;
      await tx.supply.update({ where: { id }, data: { quantity: newQty, costPrice: avg, ...(supplier ? { supplier } : {}) } });
      const m = await tx.stockMovement.create({
        data: { supplyId: id, type: "IN", quantity: qty, unitCost, balanceAfter: newQty, note: [supplier, f.optStr("note")].filter(Boolean).join(" – ") || null, createdById: me.id },
      });
      if (recordExpense && total > 0) {
        await tx.cashEntry.create({
          data: { type: "EXPENSE", category: "Vật tư", amount: total, date: new Date(), method: "BANK_TRANSFER", note: `Nhập kho: ${qtyVN(qty)} ${cur.unit} ${cur.name}`, movementId: m.id, createdById: me.id },
        });
      }
      return cur;
    });
    return { message: `Đã nhập ${qtyVN(qty)} ${s.unit}${recordExpense && total > 0 ? ` và ghi chi ${vnd(total)}` : ""}` };
  }

  /** Xuất kho cho sản xuất – có thể gắn với một đơn để tính giá vốn đơn hàng */
  async stockOut(me: AuthUser, id: string, f: FormBody) {
    const qty = parseQty(f.raw("quantity"));
    if (!(qty > 0)) fail("Số lượng xuất phải lớn hơn 0");
    const orderId = await this.findOrderId(f.optStr("orderCode"));
    const result = await this.prisma.$transaction(async (tx) => {
      const cur = await tx.supply.findUniqueOrThrow({ where: { id } });
      // chỉ trừ khi đủ tồn (chống xuất âm khi nhiều người thao tác cùng lúc)
      const r = await tx.supply.updateMany({ where: { id, quantity: { gte: qty } }, data: { quantity: { decrement: qty } } });
      if (r.count === 0) return { ok: false as const, cur };
      const after = Math.round((cur.quantity - qty) * 100) / 100;
      await tx.stockMovement.create({
        data: { supplyId: id, type: "OUT", quantity: qty, unitCost: cur.costPrice, balanceAfter: after, orderId, note: f.optStr("note"), createdById: me.id },
      });
      return { ok: true as const, cur };
    });
    if (!result.ok) fail(`Không đủ tồn kho (còn ${qtyVN(result.cur.quantity)} ${result.cur.unit})`);
    return { message: `Đã xuất ${qtyVN(qty)} ${result.cur.unit} ${result.cur.name}` };
  }

  /** Kiểm kê: đặt lại tồn thực tế, ghi nhận chênh lệch */
  async adjust(me: AuthUser, id: string, f: FormBody) {
    const actual = parseQty(f.raw("actual"));
    if (!(actual >= 0)) fail("Số lượng thực tế không hợp lệ");
    const cur = await this.prisma.supply.findUniqueOrThrow({ where: { id } });
    const diff = Math.round((actual - cur.quantity) * 100) / 100;
    if (diff === 0) return { message: "Tồn thực tế khớp với sổ, không cần điều chỉnh" };
    await this.prisma.$transaction([
      this.prisma.supply.update({ where: { id }, data: { quantity: actual } }),
      this.prisma.stockMovement.create({
        data: { supplyId: id, type: "ADJUST", quantity: diff, unitCost: cur.costPrice, balanceAfter: actual, note: f.optStr("note") ?? "Kiểm kê định kỳ", createdById: me.id },
      }),
    ]);
    return { message: `Đã kiểm kê: ${diff > 0 ? "+" : ""}${qtyVN(diff)} ${cur.unit}` };
  }

  /** Hoàn tác thao tác gần nhất của một vật tư (khi nhập nhầm) */
  async undo(movementId: string) {
    const m = await this.prisma.stockMovement.findUniqueOrThrow({ where: { id: movementId }, include: { supply: true } });
    const last = await this.prisma.stockMovement.findFirst({ where: { supplyId: m.supplyId }, orderBy: { createdAt: "desc" } });
    if (last?.id !== m.id) fail("Chỉ hoàn tác được thao tác gần nhất");
    const delta = m.type === "OUT" ? m.quantity : -m.quantity;
    const after = Math.round((m.supply.quantity + delta) * 100) / 100;
    if (after < 0) fail("Không thể hoàn tác: tồn kho sẽ bị âm");
    await this.prisma.$transaction([
      this.prisma.cashEntry.deleteMany({ where: { movementId: m.id } }),
      this.prisma.stockMovement.delete({ where: { id: m.id } }),
      this.prisma.supply.update({ where: { id: m.supplyId }, data: { quantity: after } }),
    ]);
    return { message: "Đã hoàn tác thao tác gần nhất", supplyId: m.supplyId };
  }
}
