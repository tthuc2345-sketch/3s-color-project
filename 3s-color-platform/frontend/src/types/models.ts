// Tự sinh từ backend/prisma/schema.prisma – kiểu dữ liệu API trả về (ngày giờ được chuyển thành Date).
// Chạy lại: node scripts/gen-types.mjs ../backend/prisma/schema.prisma src/types/models.ts

export type Role = "CUSTOMER" | "EDITOR" | "SALES" | "DESIGNER" | "PRODUCTION" | "WAREHOUSE" | "ACCOUNTANT" | "MANAGER" | "ADMIN";
export type CategoryType = "DESIGN" | "PRINT" | "TEMPLATE";
export type PricingMode = "FIXED" | "AREA" | "UNIT";
export type FileKind = "TEMPLATE_SOURCE" | "CUSTOMER_UPLOAD" | "DELIVERY";
export type OrderStatus = "PENDING" | "CONFIRMED" | "DESIGNING" | "PROOFING" | "PRINTING" | "FINISHING" | "SHIPPING" | "COMPLETED" | "CANCELLED";
export type PaymentMethod = "COD" | "BANK_TRANSFER";
export type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "REFUNDED";
export type CouponType = "PERCENT" | "FIXED";
export type RequestStatus = "NEW" | "PROCESSING" | "QUOTED" | "DONE" | "CANCELLED";
export type StockType = "IN" | "OUT" | "ADJUST";
export type CashType = "INCOME" | "EXPENSE";

export type User = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  address: string | null;
  role: Role;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  type: CategoryType;
  description: string | null;
  image: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
};

export type Product = {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  categoryId: string;
  shortDesc: string | null;
  description: string | null;
  pricingMode: PricingMode;
  basePrice: number;
  defaultWidth: number | null;
  defaultHeight: number | null;
  sizeLabel: string | null;
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  allowUpload: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type ProductImage = {
  id: string;
  productId: string;
  url: string;
  alt: string | null;
  sortOrder: number;
};

export type Material = {
  id: string;
  name: string;
  description: string | null;
  pricePerM2: number;
  pricePerUnit: number;
  minPrice: number;
  isActive: boolean;
  sortOrder: number;
};

export type ProductMaterial = {
  productId: string;
  materialId: string;
};

export type QuantityTier = {
  id: string;
  minQty: number;
  discountPercent: number;
};

export type FileAsset = {
  id: string;
  kind: FileKind;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedById: string | null;
  productId: string | null;
  createdAt: Date;
};

export type DownloadGrant = {
  id: string;
  userId: string;
  fileId: string;
  orderId: string | null;
  createdAt: Date;
};

export type Order = {
  id: string;
  code: string;
  userId: string;
  status: OrderStatus;
  dueDate: Date | null;
  paidAmount: number;
  assigneeId: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  couponCode: string | null;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type OrderPayment = {
  id: string;
  orderId: string;
  amount: number;
  method: PaymentMethod;
  note: string | null;
  createdById: string | null;
  createdAt: Date;
};

export type OrderItem = {
  id: string;
  orderId: string;
  productId: string | null;
  productName: string;
  materialName: string | null;
  width: number | null;
  height: number | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  note: string | null;
  uploadId: string | null;
};

export type OrderStatusLog = {
  id: string;
  orderId: string;
  status: OrderStatus;
  note: string | null;
  createdAt: Date;
};

export type Coupon = {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minOrder: number;
  maxUses: number | null;
  usedCount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
  createdAt: Date;
};

export type DesignRequest = {
  id: string;
  userId: string | null;
  name: string;
  phone: string;
  email: string | null;
  service: string;
  description: string;
  budget: string | null;
  deadline: string | null;
  fileId: string | null;
  status: RequestStatus;
  adminNote: string | null;
  createdAt: Date;
};

export type ContactMessage = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  message: string;
  isRead: boolean;
  createdAt: Date;
};

export type Banner = {
  id: string;
  badge: string | null;
  title: string;
  subtitle: string | null;
  features: string[];
  note: string | null;
  image: string;
  link: string | null;
  cta: string | null;
  sortOrder: number;
  isActive: boolean;
};

export type Supply = {
  id: string;
  name: string;
  sku: string | null;
  group: string;
  unit: string;
  quantity: number;
  minQuantity: number;
  costPrice: number;
  supplier: string | null;
  note: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type StockMovement = {
  id: string;
  supplyId: string;
  type: StockType;
  quantity: number;
  unitCost: number;
  balanceAfter: number;
  orderId: string | null;
  note: string | null;
  createdById: string | null;
  createdAt: Date;
};

export type CashEntry = {
  id: string;
  type: CashType;
  category: string;
  amount: number;
  date: Date;
  method: PaymentMethod;
  note: string | null;
  orderId: string | null;
  movementId: string | null;
  createdById: string | null;
  createdAt: Date;
};

export type Setting = {
  key: string;
  value: string;
};

