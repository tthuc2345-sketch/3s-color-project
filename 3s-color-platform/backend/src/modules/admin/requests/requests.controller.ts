import { Controller, Delete, Get, Param, Patch, Query } from "@nestjs/common";
import { RequirePermission } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { RequestsService } from "./requests.service";

@Controller("admin")
@RequirePermission("requests")
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  /** GET /api/admin/requests?tab=lien-he */
  @Get("requests")
  list(@Query("tab") tab?: string) {
    return this.requests.list(tab);
  }

  /** PATCH /api/admin/requests/:id – status, adminNote */
  @Patch("requests/:id")
  @AcceptForm()
  update(@Param("id") id: string, @Form() f: FormBody) {
    return this.requests.update(id, f);
  }

  /** PATCH /api/admin/contacts/:id/toggle-read */
  @Patch("contacts/:id/toggle-read")
  toggleRead(@Param("id") id: string) {
    return this.requests.toggleContactRead(id);
  }

  /** DELETE /api/admin/contacts/:id */
  @Delete("contacts/:id")
  remove(@Param("id") id: string) {
    return this.requests.deleteContact(id);
  }
}
