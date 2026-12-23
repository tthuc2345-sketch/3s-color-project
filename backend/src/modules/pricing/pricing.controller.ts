import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { PricingService } from "./pricing.service";

@Controller()
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  /** POST /api/cart/quote – giá chính thức cho giỏ hàng & trang thanh toán */
  @Post("cart/quote")
  @HttpCode(200)
  quote(@Body() body: unknown) {
    return this.pricing.quoteCart(body);
  }

  /** POST /api/price – giá một sản phẩm */
  @Post("price")
  @HttpCode(200)
  price(@Body() body: unknown) {
    return this.pricing.priceOne(body);
  }

  /** POST /api/coupons/validate – kiểm tra mã giảm giá */
  @Post("coupons/validate")
  @HttpCode(200)
  coupon(@Body() body: unknown) {
    return this.pricing.validateCoupon(body);
  }
}
