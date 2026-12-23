import { Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission, type AuthUser } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { StaffService } from "./staff.service";

@Controller("admin/staff")
@RequirePermission("staff")
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  /** GET /api/admin/staff?q=email-khach – nhân viên + tìm khách để nâng quyền */
  @Get()
  list(@Query("q") q?: string) {
    return this.staff.list(q);
  }

  /** POST /api/admin/staff – tạo tài khoản nhân viên (name, email, password, role) */
  @Post()
  @AcceptForm()
  create(@Form() f: FormBody) {
    return this.staff.create(f);
  }

  /** PATCH /api/admin/staff/:id/role – đổi vai trò */
  @Patch(":id/role")
  @AcceptForm()
  setRole(@CurrentUser() me: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.staff.setRole(me, id, f);
  }
}
