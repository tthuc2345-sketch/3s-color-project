import Link from "next/link";
import { Search } from "lucide-react";
import type { Order, OrderStatus } from "@/types/models";
import { apiGet } from "@/lib/api";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dayVN, dateVN, OPEN_STATUSES, ORDER_STATUS, PAYMENT_CLS, PAYMENT_STATUS, remaining, startOfTodayVN, vnd } from "@/lib/format";

export const metadata = { title: "Đơn hàng" };

type SP = { q?: string; status?: string; pay?: string; due?: string; staff?: string; page?: string };

/** Bộ lọc thanh toán – điều kiện lọc thực hiện ở backend */
const PAY_FILTER: Record<string, { label: string }> = {
  debt: { label: "Còn nợ (đã xác nhận)" },
  UNPAID: { label: "Chưa thanh toán" },
  PARTIAL: { label: "Đã cọc" },
  PAID: { label: "Đã thanh toán đủ" },
};

export default async function AdminOrders({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requirePermission("orders");
  const showMoney = can(me.role, "finance");
  const sp = await searchParams;
  const status = sp.status && sp.status in ORDER_STATUS ? (sp.status as OrderStatus) : undefined;
  const apiQs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) apiQs.set(k, v);
  const { orders, total, page, pages, byStatus, staff } = await apiGet<{
    orders: (Order & {
      items: { productName: string; materialName: string | null; width: number | null; height: number | null; quantity: number }[];
      assignee: { name: string } | null;
    })[];
    total: number;
    page: number;
    pages: number;
    byStatus: { status: OrderStatus; count: number }[];
    staff: { id: string; name: string }[];
  }>(`/admin/orders?${apiQs}`);
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, page: undefined, ...patch })) if (v) p.set(k, String(v));
    const s = p.toString();
    return `/admin/don-hang${s ? `?${s}` : ""}`;
  };
  const today = startOfTodayVN();
  const tomorrow = new Date(today.getTime() + 86400000);
  const countOf = (s: OrderStatus) => byStatus.find((b) => b.status === s)?.count ?? 0;
  const filtered = !!(status || sp.pay || sp.due || sp.staff || sp.q);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">Quản lý đơn hàng</h1>
          <p className="text-sm text-slate-500">{total} đơn{filtered ? " khớp bộ lọc" : ""}</p>
        </div>
        {filtered && <Link href="/admin/don-hang" className="text-sm font-semibold text-navy-700 hover:underline">Xóa bộ lọc</Link>}
      </div>

      {/* Tiến độ: bấm để lọc theo công đoạn */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Link href={qs({ status: undefined })} className={`shrink-0 rounded-xl px-3 py-2 text-sm font-semibold ${!status ? "bg-navy-900 text-white" : "bg-white text-slate-600 shadow-sm hover:bg-slate-100"}`}>
          Tất cả
        </Link>
        {(Object.keys(ORDER_STATUS) as OrderStatus[]).map((s) => (
          <Link key={s} href={qs({ status: s })} className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${status === s ? "bg-navy-900 text-white" : "bg-white text-slate-600 shadow-sm hover:bg-slate-100"}`}>
            <span className={`h-2 w-2 rounded-full ${ORDER_STATUS[s].bar}`} />
            {ORDER_STATUS[s].label}
            <span className={`rounded-md px-1.5 text-xs ${status === s ? "bg-white/20" : "bg-slate-100"}`}>{countOf(s)}</span>
          </Link>
        ))}
      </div>

      <form className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_180px_auto]">
        {status && <input type="hidden" name="status" value={status} />}
        <label className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input name="q" defaultValue={sp.q} placeholder="Mã đơn, khách hàng, SĐT, sản phẩm…" className="input pl-9" />
        </label>
        <select name="due" defaultValue={sp.due ?? ""} className="input" aria-label="Hạn giao">
          <option value="">Mọi hạn giao</option>
          <option value="overdue">Quá hạn giao</option>
          <option value="today">Giao hôm nay</option>
        </select>
        {showMoney ? (
          <select name="pay" defaultValue={sp.pay ?? ""} className="input" aria-label="Thanh toán">
            <option value="">Mọi thanh toán</option>
            {Object.entries(PAY_FILTER).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        ) : (
          <span className="hidden lg:block" />
        )}
        <select name="staff" defaultValue={sp.staff ?? ""} className="input" aria-label="Phụ trách">
          <option value="">Mọi người phụ trách</option>
          <option value="me">Đơn của tôi</option>
          <option value="none">Chưa phân công</option>
          {staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <button className="btn-primary">Lọc</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="table-x min-w-[1040px]">
          <thead>
            <tr><th>Mã đơn</th><th>Sản phẩm</th><th>Khách hàng</th><th>Hạn giao</th><th>Phụ trách</th>{showMoney && <th className="text-right">Tổng / Còn nợ</th>}<th>Tiến độ</th></tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const first = o.items[0];
              const open = OPEN_STATUSES.includes(o.status);
              const late = open && o.dueDate && o.dueDate < today;
              const dueToday = open && o.dueDate && o.dueDate >= today && o.dueDate < tomorrow;
              const debt = o.status === "PENDING" ? 0 : remaining(o); // đơn chưa xác nhận chưa tính là nợ
              return (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td>
                    <Link href={`/admin/don-hang/${o.id}`} className="font-semibold text-navy-700 hover:underline">{o.code}</Link>
                    <p className="text-xs text-slate-400">{dateVN(o.createdAt)}</p>
                  </td>
                  <td className="max-w-[260px]">
                    {first && (
                      <>
                        <p className="truncate font-medium text-slate-800">{first.productName}</p>
                        <p className="truncate text-xs text-slate-500">
                          {[first.width ? `${first.width}×${first.height} cm` : null, `${first.quantity.toLocaleString("vi-VN")} sp`, first.materialName].filter(Boolean).join(" · ")}
                          {o.items.length > 1 && ` · +${o.items.length - 1} sản phẩm`}
                        </p>
                      </>
                    )}
                  </td>
                  <td>{o.customerName}<p className="text-xs text-slate-400">{o.phone}</p></td>
                  <td>
                    {o.dueDate ? (
                      <span className={`text-sm ${late ? "font-semibold text-rose-600" : dueToday ? "font-semibold text-amber-600" : ""}`}>
                        {dayVN(o.dueDate)}
                        {late && <span className="badge ml-1 bg-rose-100 text-rose-700">Quá hạn</span>}
                        {dueToday && <span className="badge ml-1 bg-amber-100 text-amber-800">Hôm nay</span>}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Chưa đặt</span>
                    )}
                  </td>
                  <td className="text-sm">{o.assignee?.name ?? <span className="text-xs text-slate-400">Chưa phân công</span>}</td>
                  {showMoney && (
                    <td className="text-right">
                      <p className="font-semibold">{vnd(o.total)}</p>
                      {debt > 0 ? <p className="text-xs font-semibold text-rose-600">Nợ {vnd(debt)}</p> : <span className={`badge ${PAYMENT_CLS[o.paymentStatus]}`}>{PAYMENT_STATUS[o.paymentStatus]}</span>}
                    </td>
                  )}
                  <td><span className={`badge ${ORDER_STATUS[o.status].cls}`}>{ORDER_STATUS[o.status].label}</span></td>
                </tr>
              );
            })}
            {!orders.length && <tr><td colSpan={showMoney ? 7 : 6} className="py-10 text-center text-slate-500">Không có đơn hàng phù hợp</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={`${qs({})}${qs({}).includes("?") ? "&" : "?"}page=${p}`} className={`grid h-9 w-9 place-items-center rounded-lg text-sm ${p === page ? "bg-navy-900 text-white" : "bg-white"}`}>{p}</Link>
          ))}
        </div>
      )}
    </div>
  );
}
