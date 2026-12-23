import { Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission, type AuthUser } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { AdminOrdersService, type OrderListQuery } from "./admin-orders.service";

@Controller("admin")
@RequirePermission("orders")
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  /** GET /api/admin/orders?q=&status=&pay=&due=&staff=&page= */
  @Get("orders")
  list(@CurrentUser() me: AuthUser, @Query() q: OrderListQuery) {
    return this.orders.list(me, q);
  }

  /** GET /api/admin/orders/:id – chi tiết đơn, giá vốn, lịch sử khách */
  @Get("orders/:id")
  detail(@CurrentUser() me: AuthUser, @Param("id") id: string) {
    return this.orders.detail(me, id);
  }

  /** PATCH /api/admin/orders/:id/status – chuyển công đoạn (status, note) */
  @Patch("orders/:id/status")
  @AcceptForm()
  status(@Param("id") id: string, @Form() f: FormBody) {
    return this.orders.updateStatus(id, f);
  }

  /** PATCH /api/admin/orders/:id/info – hạn giao (dueDate) & người phụ trách (assigneeId) */
  @Patch("orders/:id/info")
  @AcceptForm()
  info(@Param("id") id: string, @Form() f: FormBody) {
    return this.orders.updateInfo(id, f);
  }

  /** POST /api/admin/orders/:id/payments – ghi nhận thu tiền (amount | full=1, method, note) */
  @Post("orders/:id/payments")
  @RequirePermission("finance")
  @AcceptForm()
  pay(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.orders.recordPayment(me, id, f);
  }

  /** DELETE /api/admin/payments/:id – xóa khoản thu ghi nhầm */
  @Delete("payments/:id")
  @RequirePermission("finance")
  deletePayment(@Param("id") id: string) {
    return this.orders.deletePayment(id);
  }

  /** POST /api/admin/orders/:id/refund – hoàn toàn bộ tiền (reason) */
  @Post("orders/:id/refund")
  @RequirePermission("finance")
  @AcceptForm()
  refund(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.orders.refund(me, id, f);
  }

  /** POST /api/admin/orders/:id/grants – cấp quyền tải file mẫu */
  @Post("orders/:id/grants")
  grant(@Param("id") id: string) {
    return this.orders.grantFiles(id);
  }

  /** POST /api/admin/orders/:id/delivery-files – gửi file cho khách (multipart "files") */
  @Post("orders/:id/delivery-files")
  @AcceptForm()
  deliver(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.orders.uploadDelivery(me, id, f);
  }

  /** DELETE /api/admin/grants/:id – thu hồi quyền tải */
  @Delete("grants/:id")
  revoke(@Param("id") id: string) {
    return this.orders.revokeGrant(id);
  }
}
