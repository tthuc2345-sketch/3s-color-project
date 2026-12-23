import { Module } from "@nestjs/common";
import { CatalogSetupController } from "./catalog-setup.controller";
import { CatalogSetupService } from "./catalog-setup.service";

@Module({
  controllers: [CatalogSetupController],
  providers: [CatalogSetupService],
})
export class CatalogSetupModule {}
