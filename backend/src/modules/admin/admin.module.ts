import { Module } from "@nestjs/common";
import { DashboardModule } from "./dashboard/dashboard.module";
import { AdminOrdersModule } from "./orders/admin-orders.module";
import { FinanceModule } from "./finance/finance.module";
import { InventoryModule } from "./inventory/inventory.module";
import { CashbookModule } from "./cashbook/cashbook.module";
import { AdminProductsModule } from "./products/admin-products.module";
import { CatalogSetupModule } from "./catalog-setup/catalog-setup.module";
import { CustomersModule } from "./customers/customers.module";
import { RequestsModule } from "./requests/requests.module";
import { ContentModule } from "./content/content.module";
import { StaffModule } from "./staff/staff.module";

/** Toàn bộ API trang quản trị (/api/admin/...) – mỗi endpoint kiểm tra quyền theo vai trò */
@Module({
  imports: [
    DashboardModule,
    AdminOrdersModule,
    FinanceModule,
    InventoryModule,
    CashbookModule,
    AdminProductsModule,
    CatalogSetupModule,
    CustomersModule,
    RequestsModule,
    ContentModule,
    StaffModule,
  ],
})
export class AdminModule {}
