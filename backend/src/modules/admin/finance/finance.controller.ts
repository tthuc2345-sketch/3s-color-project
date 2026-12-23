import { Controller, Get } from "@nestjs/common";
import { RequirePermission } from "../../../common/auth/decorators";
import { PrismaService } from "../../../prisma/prisma.service";
import { FinanceService } from "./finance.service";

@Controller("admin")
@RequirePermission("finance")
export class FinanceController {
  constructor(
    private readonly finance: FinanceService,
    private readonly prisma: PrismaService,
  ) {}

  /** GET /api/admin/debts – công nợ theo đơn + khoản thu gần đây */
  @Get("debts")
  debts() {
    return this.finance.debtsPage();
  }

  /** GET /api/admin/stats – số liệu tổng quan */
  @Get("stats")
  async stats() {
    const [revenue, orders, customers, products] = await Promise.all([
      this.prisma.orderPayment.aggregate({ _sum: { amount: true } }),
      this.prisma.order.groupBy({ by: ["status"], _count: true }),
      this.prisma.user.count({ where: { role: "CUSTOMER" } }),
      this.prisma.product.count({ where: { isActive: true } }),
    ]);
    return { revenue: revenue._sum.amount ?? 0, ordersByStatus: orders, customers, products };
  }
}
