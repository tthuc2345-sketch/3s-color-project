import { Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { RequirePermission } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { CatalogSetupService } from "./catalog-setup.service";

@Controller("admin")
export class CatalogSetupController {
  constructor(private readonly setup: CatalogSetupService) {}

  // ---------- Danh mục (quyền: categories) ----------
  @Get("categories")
  @RequirePermission("categories")
  categories() {
    return this.setup.categories();
  }

  @Post("categories")
  @RequirePermission("categories")
  @AcceptForm()
  createCategory(@Form() f: FormBody) {
    return this.setup.saveCategory(null, f);
  }

  @Patch("categories/:id")
  @RequirePermission("categories")
  @AcceptForm()
  updateCategory(@Param("id") id: string, @Form() f: FormBody) {
    return this.setup.saveCategory(id, f);
  }

  @Delete("categories/:id")
  @RequirePermission("categories")
  deleteCategory(@Param("id") id: string) {
    return this.setup.deleteCategory(id);
  }

  // ---------- Bảng giá: chất liệu & bậc chiết khấu (quyền: pricing) ----------
  @Get("pricing")
  @RequirePermission("pricing")
  pricing() {
    return this.setup.pricing();
  }

  @Post("materials")
  @RequirePermission("pricing")
  @AcceptForm()
  createMaterial(@Form() f: FormBody) {
    return this.setup.saveMaterial(null, f);
  }

  @Patch("materials/:id")
  @RequirePermission("pricing")
  @AcceptForm()
  updateMaterial(@Param("id") id: string, @Form() f: FormBody) {
    return this.setup.saveMaterial(id, f);
  }

  @Delete("materials/:id")
  @RequirePermission("pricing")
  deleteMaterial(@Param("id") id: string) {
    return this.setup.deleteMaterial(id);
  }

  @Post("tiers")
  @RequirePermission("pricing")
  @AcceptForm()
  createTier(@Form() f: FormBody) {
    return this.setup.saveTier(null, f);
  }

  @Patch("tiers/:id")
  @RequirePermission("pricing")
  @AcceptForm()
  updateTier(@Param("id") id: string, @Form() f: FormBody) {
    return this.setup.saveTier(id, f);
  }

  @Delete("tiers/:id")
  @RequirePermission("pricing")
  deleteTier(@Param("id") id: string) {
    return this.setup.deleteTier(id);
  }

  // ---------- Mã giảm giá (quyền: coupons) ----------
  @Get("coupons")
  @RequirePermission("coupons")
  coupons() {
    return this.setup.coupons();
  }

  @Post("coupons")
  @RequirePermission("coupons")
  @AcceptForm()
  createCoupon(@Form() f: FormBody) {
    return this.setup.saveCoupon(null, f);
  }

  @Patch("coupons/:id")
  @RequirePermission("coupons")
  @AcceptForm()
  updateCoupon(@Param("id") id: string, @Form() f: FormBody) {
    return this.setup.saveCoupon(id, f);
  }

  @Delete("coupons/:id")
  @RequirePermission("coupons")
  deleteCoupon(@Param("id") id: string) {
    return this.setup.deleteCoupon(id);
  }
}
