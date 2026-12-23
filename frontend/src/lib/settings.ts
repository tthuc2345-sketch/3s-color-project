import "server-only";
import { cache } from "react";
import { apiTry } from "./api";

export const DEFAULT_SETTINGS = {
  siteName: "3S COLOR",
  slogan: "Thiết kế sáng tạo – In ấn chuẩn màu",
  logoUrl: "/brand/logo.webp",
  hotline: "098 596 448",
  zalo: "098596448",
  facebook: "https://facebook.com/",
  email: "hello@tddesign.vn",
  address: "123 Đường Sáng Tạo, Quận 1, TP. Hồ Chí Minh",
  workingHours: "T2 – T7: 8:00 – 18:00",
  bankName: "VCB",
  bankAccount: "0000000000",
  bankOwner: "CONG TY 3S COLOR",
  shippingFee: "30000",
  freeShipFrom: "1000000",
  aboutTitle: "Về 3S COLOR",
  aboutContent:
    "3S COLOR là studio thiết kế đồ họa và xưởng in ấn trọn gói. Chúng tôi đồng hành cùng cá nhân, cửa hàng và doanh nghiệp từ ý tưởng nhận diện thương hiệu tới thành phẩm in chất lượng cao.\n\nĐội ngũ designer giàu kinh nghiệm, hệ thống máy in hiện đại và quy trình kiểm soát màu chặt chẽ giúp mỗi sản phẩm đều sắc nét, đúng hẹn.",
  uspList: "Thiết kế miễn phí khi in|Giao nhanh 24h nội thành|Bảo hành màu in|Đổi trả trong 5 ngày",
  seoDescription: "3S COLOR – dịch vụ thiết kế logo, banner, name card, catalogue, bao bì và in ấn quảng cáo trọn gói, báo giá tự động.",
};

export type SiteSettings = typeof DEFAULT_SETTINGS;

/** Cài đặt website lấy từ backend (GET /api/settings); dùng giá trị mặc định nếu API tạm thời không phản hồi */
export const getSettings = cache(async (): Promise<SiteSettings> => {
  const s = await apiTry<SiteSettings>("/settings");
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
});
