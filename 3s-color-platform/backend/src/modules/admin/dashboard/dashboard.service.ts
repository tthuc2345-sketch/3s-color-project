import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import type { AuthUser } from "../../../common/auth/decorators";
import { can } from "../../../common/domain/permissions";
import { IN_PRODUCTION, monthStartVN, OPEN_STATUSES, startOfTodayVN } from "../../../common/domain/format";
import { FinanceService } from "../finance/finance.service";

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
  ) {}

  /** Số liệu Dashboard – chỉ tính phần người dùng có quyền xem */
  async overview(user: AuthUser) {
    const money = can(user.role, "finance");
    const seeOrders = can(user.role, "orders");
    const seeRequests = can(user.role, "requests");
    const seeStock = can(user.role, "inventory");
    const seeAccounting = can(user.role, "accounting");

    const today = startOfTodayVN();
    const tomorrow = new Date(today.getTime() + 86400000);
    const thisMonth = monthStartVN(0);
    const lastMonth = monthStartVN(-1);
    const lastMonthSamePoint = new Date(lastMonth.getTime() + (Date.now() - thisMonth.getTime()));
    const open = { status: { in: OPEN_STATUSES } };
    const p = this.prisma;

    const [
      byStatus, ordersThisMonth, pending, inProduction, dueToday, overdue, proofing, unassigned, mine,
      newRequests, unreadContacts, recent, topItems, debts, revThis, revLastSame, months, supplies, cashThis,
    ] = await Promise.all([
      seeOrders ? p.order.groupBy({ by: ["status"], _count: true }) : [],
      p.order.count({ where: { createdAt: { gte: thisMonth } } }),
      p.order.count({ where: { status: "PENDING" } }),
      p.order.count({ where: { status: { in: IN_PRODUCTION } } }),
      p.order.count({ where: { ...open, dueDate: { gte: today, lt: tomorrow } } }),
      p.order.count({ where: { ...open, dueDate: { lt: today } } }),
      p.order.count({ where: { status: "PROOFING" } }),
      p.order.count({ where: { ...open, assigneeId: null } }),
      p.order.count({ where: { ...open, assigneeId: user.id } }),
      seeRequests ? p.designRequest.count({ where: { status: "NEW" } }) : 0,
      seeRequests ? p.contactMessage.count({ where: { isRead: false } }) : 0,
      seeOrders ? p.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { items: { select: { productName: true }, take: 1 } } }) : [],
      money
        ? p.orderItem.groupBy({
            by: ["productName"],
            where: { order: { status: { not: "CANCELLED" }, createdAt: { gte: new Date(Date.now() - 30 * 86400000) } } },
            _sum: { lineTotal: true, quantity: true },
            orderBy: { _sum: { lineTotal: "desc" } },
            take: 5,
          })
        : [],
      money ? this.finance.debtOrders() : [],
      money ? this.finance.cashIn(thisMonth) : 0,
      money ? this.finance.cashIn(lastMonth, lastMonthSamePoint) : 0,
      money ? Promise.all([-5, -4, -3, -2, -1, 0].map(async (k) => ({ m: monthStartVN(k), v: await this.finance.cashIn(monthStartVN(k), monthStartVN(k + 1)) }))) : [],
      seeStock ? p.supply.findMany({ where: { isActive: true }, select: { quantity: true, minQuantity: true } }) : [],
      seeAccounting ? p.cashEntry.groupBy({ by: ["type"], where: { date: { gte: thisMonth } }, _sum: { amount: true } }) : [],
    ]);
    const sumType = (t: "INCOME" | "EXPENSE") => cashThis.find((e) => e.type === t)?._sum.amount ?? 0;

    return {
      byStatus: byStatus.map((b) => ({ status: b.status, count: b._count })),
      ordersThisMonth, pending, inProduction, dueToday, overdue, proofing, unassigned, mine,
      newRequests, unreadContacts,
      recent: money ? recent : recent.map((o) => ({ ...o, total: 0, paidAmount: 0 })),
      topItems: topItems.map((t) => ({ productName: t.productName, lineTotal: t._sum.lineTotal ?? 0, quantity: t._sum.quantity ?? 0 })),
      debtTotal: debts.reduce((s, o) => s + o.debt, 0),
      debtCustomers: new Set(debts.map((o) => o.userId)).size,
      revThis, revLastSame, months,
      lowStock: supplies.filter((s) => s.quantity <= s.minQuantity).length,
      otherIncomeThis: sumType("INCOME"),
      expenseThis: sumType("EXPENSE"),
    };
  }
}
