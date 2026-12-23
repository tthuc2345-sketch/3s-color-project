import { Controller, Get } from "@nestjs/common";
import { CurrentUser, RequirePermission, type AuthUser } from "../../../common/auth/decorators";
import { DashboardService } from "./dashboard.service";

@Controller("admin/dashboard")
@RequirePermission("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** GET /api/admin/dashboard */
  @Get()
  overview(@CurrentUser() user: AuthUser) {
    return this.dashboard.overview(user);
  }
}
