import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "td_session";

/**
 * Lớp chặn đầu tiên: chưa có cookie phiên thì chuyển sang trang đăng nhập.
 * Việc xác thực token & phân quyền chi tiết do backend NestJS kiểm tra ở mọi API.
 */
export function middleware(req: NextRequest) {
  if (!req.cookies.get(SESSION_COOKIE)?.value) {
    const url = req.nextUrl.clone();
    url.pathname = "/dang-nhap";
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/tai-khoan/:path*", "/thanh-toan"],
};
