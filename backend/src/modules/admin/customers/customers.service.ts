import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AuthUser } from "../../../common/auth/decorators";
import { fail } from "../../../common/http/utils";
import { DEBT_WHERE } from "../finance/finance.service";

/** Khách hàng: danh sách, tổng chi tiêu, công nợ, khóa / mở khóa tài khoản */
@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q?: string) {
    const users = await this.prisma.user.findMany({
      where: {
        role: "CUSTOMER",
        ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { id: true, name: true, email: true, phone: true, address: true, isActive: true, createdAt: true, _count: { select: { orders: true } } },
    });
    const ids = users.map((u) => u.id);
    const [spent, owing] = await Promise.all([
      this.prisma.order.groupBy({ by: ["userId"], where: { userId: { in: ids }, status: { not: "CANCELLED" } }, _sum: { paidAmount: true } }),
      this.prisma.order.groupBy({ by: ["userId"], where: { userId: { in: ids }, ...DEBT_WHERE }, _sum: { total: true, paidAmount: true } }),
    ]);
    return {
      customers: users.map((u) => {
        const o = owing.find((s) => s.userId === u.id);
        return {
          ...u,
          spent: spent.find((s) => s.userId === u.id)?._sum.paidAmount ?? 0,
          debt: o ? (o._sum.total ?? 0) - (o._sum.paidAmount ?? 0) : 0,
        };
      }),
    };
  }

  async toggleActive(me: AuthUser, id: string) {
    if (id === me.id) fail("Không thể khóa chính mình");
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (u.role === "ADMIN" && me.role !== "ADMIN") fail("Không đủ quyền");
    await this.prisma.user.update({ where: { id }, data: { isActive: !u.isActive } });
    return { message: u.isActive ? "Đã khóa tài khoản" : "Đã mở khóa tài khoản" };
  }
}
