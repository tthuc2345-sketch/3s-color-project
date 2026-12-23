import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { SessionGuard } from "./common/auth/session.guard";
import { AllExceptionsFilter } from "./common/http/all-exceptions.filter";
import { PrismaModule } from "./prisma/prisma.module";
import { StorageModule } from "./storage/storage.module";
import { HealthModule } from "./modules/health/health.module";
import { SettingsModule } from "./modules/settings/settings.module";
import { AuthModule } from "./modules/auth/auth.module";
import { AccountModule } from "./modules/account/account.module";
import { CatalogModule } from "./modules/catalog/catalog.module";
import { PricingModule } from "./modules/pricing/pricing.module";
import { OrdersModule } from "./modules/orders/orders.module";
import { FilesModule } from "./modules/files/files.module";
import { LeadsModule } from "./modules/leads/leads.module";
import { AdminModule } from "./modules/admin/admin.module";

@Module({
  imports: [
    // hạ tầng dùng chung
    PrismaModule,
    StorageModule,
    SettingsModule,
    HealthModule,
    // website khách hàng
    AuthModule,
    AccountModule,
    CatalogModule,
    PricingModule,
    OrdersModule,
    FilesModule,
    LeadsModule,
    // trang quản trị
    AdminModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
