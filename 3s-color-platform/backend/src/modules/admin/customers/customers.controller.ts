import { Controller, Get, Patch, Param, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission, type AuthUser } from "../../../common/auth/decorators";
import { CustomersService } from "./customers.service";

@Controller("admin")
@RequirePermission("customers")
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  /** GET /api/admin/customers?q= – không trả về mật khẩu */
  @Get("customers")
  list(@Query("q") q?: string) {
    return this.customers.list(q);
  }

  /** PATCH /api/admin/users/:id/toggle-active – khóa / mở khóa */
  @Patch("users/:id/toggle-active")
  toggle(@CurrentUser() me: AuthUser, @Param("id") id: string) {
    return this.customers.toggleActive(me, id);
  }
}
