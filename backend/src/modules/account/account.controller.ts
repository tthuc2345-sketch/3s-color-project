import { Body, Controller, Patch } from "@nestjs/common";
import { Auth, CurrentUser, type AuthUser } from "../../common/auth/decorators";
import { AccountService } from "./account.service";

@Controller("account")
@Auth()
export class AccountController {
  constructor(private readonly account: AccountService) {}

  /** PATCH /api/account – cập nhật hồ sơ, đổi mật khẩu */
  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.account.updateProfile(user.id, body);
  }
}
