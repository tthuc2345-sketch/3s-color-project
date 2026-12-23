import "dotenv/config"; // nạp file .env khi chạy local (trong Docker biến môi trường do docker-compose cung cấp)
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import express from "express";
import { AppModule } from "./app.module";
import { MEDIA_DIR } from "./storage/storage.service";

async function bootstrap() {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
    throw new Error("Thiếu AUTH_SECRET (tối thiểu 32 ký tự) trong biến môi trường");
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  app.use(cookieParser());
  app.use((_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  // Ảnh công khai do quản trị viên tải lên (sản phẩm, banner, logo)
  app.use(
    "/media",
    express.static(MEDIA_DIR, {
      dotfiles: "deny",
      index: false,
      maxAge: "7d",
      setHeaders: (res) => res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox"),
    }),
  );

  app.setGlobalPrefix("api");
  const origins = (process.env.CORS_ORIGINS || "http://localhost:3000").split(",").map((s) => s.trim());
  app.enableCors({ origin: origins, credentials: true });
  app.enableShutdownHooks();

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port, "0.0.0.0");
  console.log(`3S COLOR API đang chạy tại http://localhost:${port}/api`);
}

bootstrap();
