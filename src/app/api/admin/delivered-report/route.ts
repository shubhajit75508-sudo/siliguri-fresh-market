import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/api-auth";
import { getPriceForWeight } from "@/lib/utils";
import {
  istDayBounds,
  todayIST,
  type BoySummary,
  type DeliveredReport,
  type ReportItem,
  type ReportOrder,
  type ReportPaymentType,
} from "@/lib/delivered-report";

export const dynamic = "force-dynamic";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * GET /api/admin/delivered-report?date=YYYY-MM-DD
 * All orders marked delivered on that IST calendar day, with itemised products,
 * payment mode (cash / UPI collected / prepaid) and per-delivery-boy totals.
 */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });

  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  let from: string;
  let to: string;
  if (fromParam && toParam) {
    from = fromParam;
    to = toParam;
  } else {
    from = to = dateParam || todayIST();
  }

  const validDate = (d: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00+05:30`));
  if (!validDate(from) || !validDate(to)) {
    return NextResponse.json({ error: "Invalid date (use YYYY-MM-DD)" }, { status: 400 });
  }
  if (from > to) {
    return NextResponse.json({ error: "Start date must be before end date" }, { status: 400 });
  }

  const start = istDayBounds(from).start;
  const end = istDayBounds(to).end;

  const [{ data: orders, error }, { data: boys }] = await Promise.all([
    supabaseAdmin
      .from("orders")
      .select("id,total,delivery_fee,payment_method,payment_status,order_source,delivered_at,delivery_boy_id,customer_name,customer_phone,address_snapshot,items")
      .eq("status", "delivered")
      .gte("delivered_at", start)
      .lte("delivered_at", end)
      .order("delivered_at", { ascending: true }),
    supabaseAdmin.from("delivery_boys").select("id,name"),
  ]);

  if (error) {
    console.error("[delivered-report] query error:", error.code);
    return NextResponse.json({ error: "Failed to load delivered orders" }, { status: 500 });
  }

  const boyNames = new Map<string, string>();
  for (const b of boys ?? []) boyNames.set(String(b.id), String(b.name ?? "Partner"));

  const reportOrders: ReportOrder[] = (orders ?? []).map((o) => {
    const rawItems = Array.isArray(o.items) ? (o.items as Record<string, unknown>[]) : [];
    const items: ReportItem[] = rawItems.map((it) => {
      const p = (it.product ?? {}) as Record<string, unknown>;
      const price = Number(p.price ?? 0);
      const wp = p.weightPrices as { weight: string; price: number }[] | undefined;
      const quantity = Math.max(1, Number(it.quantity) || 1);
      const stored = Number(it.unitPrice ?? 0);
      const unitPrice = stored > 0 ? stored : getPriceForWeight(price, it.selectedWeight as string | undefined, wp) || price;
      return {
        name: String(p.name ?? "Item"),
        quantity,
        weight: it.selectedWeight ? String(it.selectedWeight) : undefined,
        cut: it.selectedCut ? String(it.selectedCut) : undefined,
        cleaning: it.selectedCleaning ? String(it.selectedCleaning) : undefined,
        unitPrice: round2(unitPrice),
        lineTotal: round2(unitPrice * quantity),
        image: p.image ? String(p.image) : undefined,
      };
    });

    const snap = (o.address_snapshot ?? {}) as Record<string, unknown>;
    const collected = snap.payment_collected as { method?: string; amount?: number; at?: string } | undefined;
    const paymentType: ReportPaymentType =
      collected?.method === "cash" ? "cash" : collected?.method === "upi" ? "upi" : "prepaid";
    const total = Number(o.total ?? 0);
    const collectedAmount =
      paymentType === "prepaid"
        ? total
        : Number(collected?.amount ?? 0) || total;

    const boyId = o.delivery_boy_id ? String(o.delivery_boy_id) : undefined;

    return {
      id: String(o.id),
      deliveredAt: String(o.delivered_at ?? ""),
      customerName: String(o.customer_name ?? "").trim() || "Customer",
      customerPhone: String(o.customer_phone ?? ""),
      area: String(snap.area ?? ""),
      addressLine: String(snap.line1 ?? ""),
      deliveryBoyId: boyId,
      deliveryBoyName: boyId ? boyNames.get(boyId) ?? "Partner" : "Unassigned",
      orderSource: String(o.order_source ?? "site"),
      paymentMethod: String(o.payment_method ?? "cod"),
      paymentType,
      collectedAmount: round2(collectedAmount),
      collectedAt: collected?.at ? String(collected.at) : undefined,
      items,
      total: round2(total),
      deliveryFee: Number(o.delivery_fee ?? snap.delivery_fee ?? 0) || 0,
    };
  });

  const summary = {
    totalOrders: reportOrders.length,
    totalSales: round2(reportOrders.reduce((s, o) => s + o.total, 0)),
    totalItems: reportOrders.reduce((s, o) => s + o.items.reduce((n, i) => n + i.quantity, 0), 0),
    cashOrders: 0,
    cashAmount: 0,
    upiOrders: 0,
    upiAmount: 0,
    prepaidOrders: 0,
    prepaidAmount: 0,
    manualOrders: 0,
    siteOrders: 0,
    deliveryFees: round2(reportOrders.reduce((s, o) => s + o.deliveryFee, 0)),
  };

  const boyMap = new Map<string, BoySummary>();
  for (const o of reportOrders) {
    if (o.paymentType === "cash") {
      summary.cashOrders += 1;
      summary.cashAmount += o.collectedAmount;
    } else if (o.paymentType === "upi") {
      summary.upiOrders += 1;
      summary.upiAmount += o.collectedAmount;
    } else {
      summary.prepaidOrders += 1;
      summary.prepaidAmount += o.total;
    }
    if (o.orderSource === "manual") summary.manualOrders += 1;
    else summary.siteOrders += 1;

    const key = o.deliveryBoyId ?? "unassigned";
    const entry =
      boyMap.get(key) ??
      {
        boyId: key,
        boyName: o.deliveryBoyName,
        orders: 0,
        cashOrders: 0,
        cashAmount: 0,
        upiOrders: 0,
        upiAmount: 0,
        prepaidOrders: 0,
        prepaidAmount: 0,
        totalAmount: 0,
      };
    entry.orders += 1;
    entry.totalAmount += o.total;
    if (o.paymentType === "cash") {
      entry.cashOrders += 1;
      entry.cashAmount += o.collectedAmount;
    } else if (o.paymentType === "upi") {
      entry.upiOrders += 1;
      entry.upiAmount += o.collectedAmount;
    } else {
      entry.prepaidOrders += 1;
      entry.prepaidAmount += o.total;
    }
    boyMap.set(key, entry);
  }

  const byBoy = Array.from(boyMap.values())
    .map((b) => ({
      ...b,
      cashAmount: round2(b.cashAmount),
      upiAmount: round2(b.upiAmount),
      prepaidAmount: round2(b.prepaidAmount),
      totalAmount: round2(b.totalAmount),
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  summary.cashAmount = round2(summary.cashAmount);
  summary.upiAmount = round2(summary.upiAmount);
  summary.prepaidAmount = round2(summary.prepaidAmount);

  // Best sellers / product totals for the selected period.
  const productMap = new Map<string, { name: string; quantity: number; revenue: number; orderIds: Set<string> }>();
  for (const o of reportOrders) {
    for (const it of o.items) {
      const entry =
        productMap.get(it.name) ?? { name: it.name, quantity: 0, revenue: 0, orderIds: new Set<string>() };
      entry.quantity += it.quantity;
      entry.revenue += it.lineTotal;
      entry.orderIds.add(o.id);
      productMap.set(it.name, entry);
    }
  }
  const byProduct = Array.from(productMap.values())
    .map((p) => ({
      name: p.name,
      quantity: p.quantity,
      revenue: round2(p.revenue),
      orders: p.orderIds.size,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const report: DeliveredReport = {
    date: to,
    from,
    to,
    orders: reportOrders,
    summary,
    byBoy,
    byProduct,
  };
  return NextResponse.json(report);
}
