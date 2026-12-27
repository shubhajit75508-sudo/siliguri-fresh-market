export interface ReportItem {
  name: string;
  quantity: number;
  weight?: string;
  cut?: string;
  cleaning?: string;
  unitPrice: number;
  lineTotal: number;
  image?: string;
}

export type ReportPaymentType = "cash" | "upi" | "prepaid";

export interface ReportOrder {
  id: string;
  deliveredAt: string;
  customerName: string;
  customerPhone: string;
  area: string;
  addressLine: string;
  deliveryBoyId?: string;
  deliveryBoyName: string;
  orderSource: string;
  paymentMethod: string;
  paymentType: ReportPaymentType;
  collectedAmount: number;
  collectedAt?: string;
  items: ReportItem[];
  total: number;
  deliveryFee: number;
}

export interface BoySummary {
  boyId: string;
  boyName: string;
  orders: number;
  cashOrders: number;
  cashAmount: number;
  upiOrders: number;
  upiAmount: number;
  prepaidOrders: number;
  prepaidAmount: number;
  totalAmount: number;
}

export interface ReportSummary {
  totalOrders: number;
  totalSales: number;
  totalItems: number;
  cashOrders: number;
  cashAmount: number;
  upiOrders: number;
  upiAmount: number;
  prepaidOrders: number;
  prepaidAmount: number;
  manualOrders: number;
  siteOrders: number;
  deliveryFees: number;
}

export interface ProductSummary {
  name: string;
  quantity: number;
  revenue: number;
  orders: number;
}

export interface DeliveredReport {
  date: string;
  from: string;
  to: string;
  orders: ReportOrder[];
  summary: ReportSummary;
  byBoy: BoySummary[];
  byProduct: ProductSummary[];
}

/** Today's date (YYYY-MM-DD) in India Standard Time. */
export function todayIST(now: number = Date.now()): string {
  return new Date(now + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** UTC ISO bounds for a calendar day in IST (Siliguri). */
export function istDayBounds(date: string): { start: string; end: string } {
  return {
    start: new Date(`${date}T00:00:00+05:30`).toISOString(),
    end: new Date(`${date}T23:59:59.999+05:30`).toISOString(),
  };
}

export function formatReportTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}
