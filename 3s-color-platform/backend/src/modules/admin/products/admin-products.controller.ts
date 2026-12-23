import { Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission, type AuthUser } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { AdminProductsService } from "./admin-products.service";

@Controller("admin")
@RequirePermission("products")
export class AdminProductsController {
  constructor(private readonly products: AdminProductsService) {}

  /** GET /api/admin/products?q=&cat= */
  @Get("products")
  list(@Query("q") q?: string, @Query("cat") cat?: string) {
    return this.products.list(q, cat);
  }

  /** GET /api/admin/products/options – danh mục + chất liệu cho form */
  @Get("products/options")
  options() {
    return this.products.formOptions();
  }

  /** GET /api/admin/products/:id */
  @Get("products/:id")
  detail(@Param("id") id: string) {
    return this.products.detail(id);
  }

  /** POST /api/admin/products – multipart: thông tin + images[] + sourceFiles[] */
  @Post("products")
  @AcceptForm()
  create(@CurrentUser() user: AuthUser, @Form() f: FormBody) {
    return this.products.save(user, null, f);
  }

  /** PATCH /api/admin/products/:id */
  @Patch("products/:id")
  @AcceptForm()
  update(@CurrentUser() user: AuthUser, @Param("id") id: string, @Form() f: FormBody) {
    return this.products.save(user, id, f);
  }

  /** DELETE /api/admin/products/:id – xóa (hoặc ẩn nếu đã có khách mua) */
  @Delete("products/:id")
  remove(@Param("id") id: string) {
    return this.products.remove(id);
  }

  /** DELETE /api/admin/product-images/:id */
  @Delete("product-images/:id")
  removeImage(@Param("id") id: string) {
    return this.products.removeImage(id);
  }

  /** DELETE /api/admin/product-files/:id */
  @Delete("product-files/:id")
  removeFile(@Param("id") id: string) {
    return this.products.removeSourceFile(id);
  }
}
