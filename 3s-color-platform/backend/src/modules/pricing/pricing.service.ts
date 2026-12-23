import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { calculatePrice, couponDiscount, LIMITS } from "../../common/domain/pricing";
import { fail, parse } from "../../common/http/utils";
import { SettingsService } from "../settings/settings.service";

export const cartItemSchema = z.object({
  productId: z.string().min(1).max(50),
  materialId: z.string().max(50).nullish(),
  width: z.number().int().min(LIMITS.minSize).max(LIMITS.maxSize).nullish(),
  height: z.number().int().min(LIMITS.minSize).max(LIMITS.maxSize).nullish(),
  quantity: z.number().int().min(LIMITS.minQty).max(LIMITS.maxQty),
  uploadId: z.string().max(50).nullish(),
  note: z.string().max(500).nullish(),
});
export type CartInput = z.infer<typeof cartItemSchema>;

export type QuotedLine = CartInput & {
  ok: boolean;
  error?: string;
  productName: string;
  materialName: string | null;
  unitPrice: number;
  lineTotal: number;
  isDigital: boolean;
};

const quoteSchema = z.object({ items: z.array(cartItemSchema).min(1).max(50), couponCode: z.string().max(50).nullish() });
const couponSchema = z.object({ code: z.string().min(1).max(50), subtotal: z.number().int().min(0) });

/** Báo giá: luôn tính lại theo dữ liệu CSDL, không tin giá do client gửi lên */
@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async quoteItems(items: CartInput[]): Promise<QuotedLine[]> {
    const ids = [...new Set(items.map((i) => i.productId))];
    const [products, tiers] = await Promise.all([
      this.prisma.product.findMany({ where: { id: { in: ids } }, include: { category: true, materials: { include: { material: true } } } }),
      this.prisma.quantityTier.findMany(),
    ]);
    return items.map((it) => {
      const p = products.find((x) => x.id === it.productId);
      const base = { ...it, productName: p?.name ?? "Sản phẩm không tồn tại", materialName: null, unitPrice: 0, lineTotal: 0, isDigital: false };
      if (!p || !p.isActive || !p.category.isActive) return { ...base, ok: false, error: "Sản phẩm đã ngừng kinh doanh" };
      const mats = p.materials.map((m) => m.material).filter((m) => m.isActive);
      let material = null;
      if (mats.length) {
        material = mats.find((m) => m.id === it.materialId) ?? null;
        if (!material) return { ...base, ok: false, error: "Vui lòng chọn lại chất liệu" };
      }
      if (p.pricingMode === "AREA" && (!it.width || !it.height)) return { ...base, ok: false, error: "Thiếu kích thước" };
      const price = calculatePrice({
        pricingMode: p.pricingMode,
        basePrice: p.basePrice,
        width: p.pricingMode === "AREA" ? it.width : null,
        height: p.pricingMode === "AREA" ? it.height : null,
        quantity: it.quantity,
        material,
        tiers,
      });
      return {
        ...base,
        width: p.pricingMode === "AREA" ? it.width : null,
        height: p.pricingMode === "AREA" ? it.height : null,
        ok: true,
        materialName: material?.name ?? null,
        unitPrice: price.unitPrice,
        lineTotal: price.lineTotal,
        isDigital: p.category.type === "TEMPLATE",
      };
    });
  }

  async findCoupon(code?: string | null) {
    if (!code) return null;
    const c = await this.prisma.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
    const now = new Date();
    if (!c || !c.isActive) return { error: "Mã giảm giá không tồn tại" } as const;
    if (c.startsAt && c.startsAt > now) return { error: "Mã giảm giá chưa có hiệu lực" } as const;
    if (c.endsAt && c.endsAt < now) return { error: "Mã giảm giá đã hết hạn" } as const;
    if (c.maxUses != null && c.usedCount >= c.maxUses) return { error: "Mã giảm giá đã hết lượt sử dụng" } as const;
    return { coupon: c } as const;
  }

  /** Tạm tính, giảm giá, phí vận chuyển, tổng thanh toán */
  async computeTotals(lines: QuotedLine[], couponCode?: string | null) {
    const s = await this.settings.getAll();
    const valid = lines.filter((l) => l.ok);
    const subtotal = valid.reduce((sum, l) => sum + l.lineTotal, 0);
    let couponError: string | undefined;
    let discount = 0;
    let appliedCode: string | null = null;
    if (couponCode) {
      const r = await this.findCoupon(couponCode);
      if (r && "error" in r) couponError = r.error;
      else if (r) {
        if (subtotal < r.coupon.minOrder) couponError = `Đơn tối thiểu ${new Intl.NumberFormat("vi-VN").format(r.coupon.minOrder)}đ để dùng mã này`;
        else {
          discount = couponDiscount(subtotal, r.coupon);
          appliedCode = r.coupon.code;
        }
      }
    }
    const physical = valid.some((l) => !l.isDigital);
    const freeFrom = Number(s.freeShipFrom) || 0;
    const shippingFee = !physical || subtotal === 0 || (freeFrom > 0 && subtotal >= freeFrom) ? 0 : Number(s.shippingFee) || 0;
    return { subtotal, discount, shippingFee, total: Math.max(0, subtotal - discount) + shippingFee, couponCode: appliedCode, couponError };
  }

  /** Giỏ hàng: giá từng dòng + tổng */
  async quoteCart(body: unknown) {
    const d = parse(quoteSchema, body);
    const lines = await this.quoteItems(d.items);
    const totals = await this.computeTotals(lines, d.couponCode);
    return {
      lines: lines.map((l) => ({ ok: l.ok, error: l.error, unitPrice: l.unitPrice, lineTotal: l.lineTotal, materialName: l.materialName })),
      ...totals,
    };
  }

  /** Giá một sản phẩm theo kích thước/chất liệu/số lượng */
  async priceOne(body: unknown) {
    const item = parse(cartItemSchema, body);
    const [line] = await this.quoteItems([item]);
    if (!line.ok) fail(line.error ?? "Không tính được giá");
    return { unitPrice: line.unitPrice, lineTotal: line.lineTotal, materialName: line.materialName };
  }

  async validateCoupon(body: unknown) {
    const r0 = couponSchema.safeParse(body ?? {});
    if (!r0.success) return fail("Dữ liệu không hợp lệ");
    const r = await this.findCoupon(r0.data.code);
    if (!r || "error" in r) return fail(r?.error ?? "Mã không hợp lệ", 404);
    if (r0.data.subtotal < r.coupon.minOrder) fail("Chưa đạt giá trị đơn tối thiểu");
    return { code: r.coupon.code, discount: couponDiscount(r0.data.subtotal, r.coupon) };
  }
}
