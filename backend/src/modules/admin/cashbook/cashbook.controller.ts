import { Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission, type AuthUser } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { CashbookService } from "./cashbook.service";

@Controller("admin")
@RequirePermission("accounting")
export class CashbookController {
  constructor(private readonly cashbook: CashbookService) {}

  /** GET /api/admin/cashbook?m=YYYY-MM&type=in|out */
  @Get("cashbook")
  month(@Query("m") m?: string, @Query("type") type?: string) {
    return this.cashbook.month(m, type);
  }

  /** POST /api/admin/cash-entries – ghi khoản thu/chi (kind="EXPENSE|Vật tư", amount, date, method, orderCode, note) */
  @Post("cash-entries")
  @AcceptForm()
  create(@CurrentUser() me: AuthUser, @Form() f: FormBody) {
    return this.cashbook.create(me, f);
  }

  /** DELETE /api/admin/cash-entries/:id */
  @Delete("cash-entries/:id")
  remove(@Param("id") id: string) {
    return this.cashbook.remove(id);
  }
}
