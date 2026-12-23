import { HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import type { AuthUser } from "../../common/auth/decorators";
import { orderCode } from "../../common/domain/format";
import { fail, parse } from "../../common/http/utils";
import { cartItemSchema, PricingService } from "../pricing/pricing.service";

const orderSchema = z.object({
  customerName: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100),
  phone: z.string().trim().regex(/^[0-9+ ]{9,15}$/, "Số điện thoại không hợp lệ"),
  email: z.string().trim().email("Email không hợp lệ").max(150),
  address: z.string().trim().min(5, "Vui lòng nhập địa chỉ").max(300),
  note: z.string().trim().max(1000).optional(),
  paymentMethod: z.enum(["COD", "BANK_TRANSFER"]),
  couponCode: z.string().max(50).nullish(),
  items: z.array(cartItemSchema).min(1, "Giỏ hàng trống").max(50),
});

/** Đơn hàng phía khách hàng: đặt hàng, xem danh sách & chi tiết đơn của mình */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

  listMine(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, code: true, status: true, paymentStatus: true, paymentMethod: true, total: true, createdAt: true, _count: { select: { items: true } } },
    });
  }

  /** Chi tiết đơn + file được tải + tiến độ */
  async detailMine(userId: string, code: string) {
    const order = await this.prisma.order.findFirst({
      where: { code, userId },
      include: {
        items: { include: { upload: { select: { id: true, originalName: true } }, product: { select: { slug: true } } } },
        logs: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!order) throw new NotFoundException("Không tìm thấy đơn hàng");
    const productIds = order.items.map((i) => i.productId).filter(Boolean) as string[];
    const [grants, templateCount] = await Promise.all([
      this.prisma.downloadGrant.findMany({
        where: { userId, OR: [{ orderId: order.id }, { file: { productId: { in: productIds } } }] },
        include: { file: { select: { id: true, originalName: true, size: true, kind: true } } },
      }),
      this.prisma.fileAsset.count({ where: { productId: { in: productIds }, kind: "TEMPLATE_SOURCE" } }),
    ]);
    return { order, grants, hasTemplates: templateCount > 0 };
  }

  /** Tạo đơn hàng – giá luôn tính lại ở máy chủ */
  async create(user: AuthUser, body: unknown) {
    const d = parse(orderSchema, body);
    const lines = await this.pricing.quoteItems(d.items);
    const bad = lines.find((l) => !l.ok);
    if (bad) fail(`${bad!.productName}: ${bad!.error}`);

    // file đính kèm phải là file khách tải lên, của chính user hoặc chưa gán chủ
    const uploadIds = [...new Set(lines.map((l) => l.uploadId).filter(Boolean) as string[])];
    if (uploadIds.length) {
      const files = await this.prisma.fileAsset.findMany({ where: { id: { in: uploadIds }, kind: "CUSTOMER_UPLOAD", OR: [{ uploadedById: user.id }, { uploadedById: null }] } });
      if (files.length !== uploadIds.length) fail("File đính kèm không hợp lệ, vui lòng tải lại");
    }

    const totals = await this.pricing.computeTotals(lines, d.couponCode);
    if (d.couponCode && totals.couponError) fail(totals.couponError);

    try {
      const order = await this.prisma.$transaction(async (tx) => {
        if (totals.couponCode) {
          const c = await tx.coupon.findUniqueOrThrow({ where: { code: totals.couponCode } });
          const updated = await tx.coupon.updateMany({
            where: { id: c.id, ...(c.maxUses != null ? { usedCount: { lt: c.maxUses } } : {}) },
            data: { usedCount: { increment: 1 } },
          });
          if (updated.count === 0) throw new Error("COUPON_EXHAUSTED");
        }
        if (uploadIds.length) await tx.fileAsset.updateMany({ where: { id: { in: uploadIds }, uploadedById: null }, data: { uploadedById: user.id } });
        return tx.order.create({
          data: {
            code: orderCode(),
            userId: user.id,
            paymentMethod: d.paymentMethod,
            subtotal: totals.subtotal,
            discount: totals.discount,
            shippingFee: totals.shippingFee,
            total: totals.total,
            couponCode: totals.couponCode,
            customerName: d.customerName,
            phone: d.phone,
            email: d.email,
            address: d.address,
            note: d.note || null,
            items: {
              create: lines.map((l) => ({
                productId: l.productId,
                productName: l.productName,
                materialName: l.materialName,
                width: l.width ?? null,
                height: l.height ?? null,
                quantity: l.quantity,
                unitPrice: l.unitPrice,
                lineTotal: l.lineTotal,
                note: l.note ?? null,
                uploadId: l.uploadId ?? null,
              })),
            },
            logs: { create: { status: "PENDING", note: "Khách đặt hàng" } },
          },
        });
      });
      // lưu thông tin giao hàng cho lần sau
      if (!user.phone || !user.address) {
        await this.prisma.user.update({ where: { id: user.id }, data: { phone: user.phone ?? d.phone, address: user.address ?? d.address } });
      }
      return { code: order.code, total: order.total };
    } catch (e) {
      if (e instanceof Error && e.message === "COUPON_EXHAUSTED") fail("Mã giảm giá đã hết lượt sử dụng");
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") fail("Vui lòng thử lại", HttpStatus.CONFLICT);
      throw e;
    }
  }
}
