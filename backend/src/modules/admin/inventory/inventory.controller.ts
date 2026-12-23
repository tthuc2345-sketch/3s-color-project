import { Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission, type AuthUser } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { InventoryService, type SupplyQuery } from "./inventory.service";

@Controller("admin")
@RequirePermission("inventory")
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  /** GET /api/admin/supplies?q=&group=&low=&all= */
  @Get("supplies")
  list(@CurrentUser() me: AuthUser, @Query() q: SupplyQuery) {
    return this.inventory.list(me, q);
  }

  /** GET /api/admin/supplies/:id – thông tin + 100 phiếu gần nhất */
  @Get("supplies/:id")
  detail(@CurrentUser() me: AuthUser, @Param("id") id: string) {
    return this.inventory.detail(me, id);
  }

  /** POST /api/admin/supplies – thêm vật tư (kèm tồn đầu kỳ) */
  @Post("supplies")
  @AcceptForm()
  create(@CurrentUser() me: AuthUser, @Form() f: FormBody) {
    return this.inventory.save(me, null, f);
  }

  /** PATCH /api/admin/supplies/:id – sửa thông tin vật tư */
  @Patch("supplies/:id")
  @AcceptForm()
  update(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.inventory.save(me, id, f);
  }

  /** POST /api/admin/supplies/:id/stock-in – nhập kho (quantity, unitCost, supplier, recordExpense) */
  @Post("supplies/:id/stock-in")
  @AcceptForm()
  stockIn(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.inventory.stockIn(me, id, f);
  }

  /** POST /api/admin/supplies/:id/stock-out – xuất kho (quantity, orderCode, note) */
  @Post("supplies/:id/stock-out")
  @AcceptForm()
  stockOut(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.inventory.stockOut(me, id, f);
  }

  /** POST /api/admin/supplies/:id/adjust – kiểm kê (actual, note) */
  @Post("supplies/:id/adjust")
  @AcceptForm()
  adjust(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.inventory.adjust(me, id, f);
  }

  /** DELETE /api/admin/stock-movements/:id – hoàn tác phiếu gần nhất */
  @Delete("stock-movements/:id")
  undo(@Param("id") id: string) {
    return this.inventory.undo(id);
  }
}
