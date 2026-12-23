import { Body, Controller, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { CurrentUser, type AuthUser } from "../../common/auth/decorators";
import { rateLimit } from "../../common/http/utils";
import { LeadsService } from "./leads.service";

@Controller()
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  /** POST /api/design-requests – yêu cầu báo giá / thiết kế riêng (form, khung chat) */
  @Post("design-requests")
  request(@Req() req: Request, @Body() body: unknown, @CurrentUser() user: AuthUser | null) {
    rateLimit(req, "design-request", 10, 60 * 60 * 1000, "Bạn gửi quá nhiều yêu cầu, thử lại sau");
    return this.leads.createRequest(body, user);
  }

  /** POST /api/contact – tin nhắn liên hệ */
  @Post("contact")
  contact(@Req() req: Request, @Body() body: unknown) {
    rateLimit(req, "contact", 10, 60 * 60 * 1000, "Bạn gửi quá nhiều tin nhắn, thử lại sau");
    return this.leads.createContact(body);
  }
}
