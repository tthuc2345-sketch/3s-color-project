import { Body, Controller, Get, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { Auth, CurrentUser, type AuthUser } from "../../common/auth/decorators";
import { rateLimit } from "../../common/http/utils";
import { OrdersService } from "./orders.service";

@Controller("orders")
@Auth()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** GET /api/orders – đơn hàng của tôi */
  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return { orders: await this.orders.listMine(user.id) };
  }

  /** GET /api/orders/:code – chi tiết đơn của tôi */
  @Get(":code")
  detail(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.orders.detailMine(user.id, code);
  }

  /** POST /api/orders – đặt hàng */
  @Post()
  create(@Req() req: Request, @CurrentUser() user: AuthUser, @Body() body: unknown) {
    rateLimit(req, "order", 20, 60 * 60 * 1000, "Bạn đặt hàng quá nhanh, vui lòng thử lại sau");
    return this.orders.create(user, body);
  }
}
