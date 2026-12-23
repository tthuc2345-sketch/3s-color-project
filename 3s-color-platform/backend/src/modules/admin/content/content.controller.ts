import { Controller, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import { RequirePermission } from "../../../common/auth/decorators";
import { AcceptForm, Form } from "../../../common/http/form.decorator";
import type { FormBody } from "../../../common/http/utils";
import { ContentService } from "./content.service";

@Controller("admin")
@RequirePermission("content")
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** GET /api/admin/content – cài đặt + danh sách banner */
  @Get("content")
  overview() {
    return this.content.overview();
  }

  /** PUT /api/admin/settings – multipart: các khóa cài đặt + logo */
  @Put("settings")
  @AcceptForm()
  saveSettings(@Form() f: FormBody) {
    return this.content.saveSettings(f);
  }

  /** POST /api/admin/banners – multipart: thông tin + image */
  @Post("banners")
  @AcceptForm()
  createBanner(@Form() f: FormBody) {
    return this.content.saveBanner(null, f);
  }

  /** PATCH /api/admin/banners/:id */
  @Patch("banners/:id")
  @AcceptForm()
  updateBanner(@Param("id") id: string, @Form() f: FormBody) {
    return this.content.saveBanner(id, f);
  }

  /** DELETE /api/admin/banners/:id */
  @Delete("banners/:id")
  deleteBanner(@Param("id") id: string) {
    return this.content.deleteBanner(id);
  }
}
