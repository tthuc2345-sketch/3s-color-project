/**
 * Nạp dữ liệu mẫu CHỈ KHI cơ sở dữ liệu còn trống (chưa có tài khoản nào).
 * Lý do: prisma/seed.ts xóa sạch dữ liệu cũ trước khi nạp, nên không được chạy lại trên CSDL đang dùng.
 */
require("dotenv/config");
const { execSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");

(async () => {
  const prisma = new PrismaClient();
  try {
    const users = await prisma.user.count();
    if (users > 0) {
      console.log(`[seed] CSDL đã có ${users} tài khoản – bỏ qua nạp dữ liệu mẫu.`);
      return;
    }
    if (!process.env.SEED_ADMIN_PASSWORD) {
      console.warn("[seed] Thiếu SEED_ADMIN_PASSWORD – bỏ qua nạp dữ liệu mẫu.");
      return;
    }
    console.log("[seed] CSDL trống – đang nạp dữ liệu mẫu…");
    execSync("npx prisma db seed", { stdio: "inherit" });
  } finally {
    await prisma.$disconnect();
  }
})().catch((e) => {
  console.error("[seed] Lỗi:", e.message);
  process.exit(1);
});
