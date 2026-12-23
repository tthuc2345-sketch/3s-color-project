import { Controller, Get } from "@nestjs/common";
import { SettingsService } from "./settings.service";

@Controller("settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** GET /api/settings – thông tin website công khai (tên, logo, hotline, Zalo, ngân hàng…) */
  @Get()
  get() {
    return this.settings.getAll();
  }
}
