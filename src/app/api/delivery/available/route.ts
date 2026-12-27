import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSession, getUserId, getRole } from "@/lib/api-auth";
import { haversineKm } from "@/lib/delivery-zone";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

const STALE_MS = 48 * 60 * 60 * 1000;

/**
 * Open pool for delivery partners: orders nobody has claimed yet.
 * Phone numbers and full addresses are intentionally omitted until the order
 * is accepted — the pool only needs area + distance to decide.
 */
export async function GET(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return NextResponse.json({ error: "Not configured" }, { status: 500 });

  const payload = await getSession(req);
  if (!payload) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (getRole(payload) !== "delivery") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const userId = getUserId(payload);
  if (!userId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const hasPos =
    Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;

  const { data, error } = await supabaseAdmin
    .from("orders")
    .select("id, customer_name, total, payment_status, items, address_snapshot, created_at")
    .is("delivery_boy_id", null)
    .eq("status", "received")
    .order("created_at", { ascending: true })
    .limit(100);

  if (error) {
    console.error("[delivery/available] query error:", error.code);
    return NextResponse.json({ error: "Failed to load open orders" }, { status: 500 });
  }

  const now = Date.now();

  const available = (data ?? [])
    .filter((o) => {
      const created = new Date(o.created_at as string).getTime();
      if (Number.isFinite(created) && now - created > STALE_MS) return false;

      const snap = (o.address_snapshot ?? {}) as Record<string, unknown>;
      const rejections = Array.isArray(snap.delivery_rejections)
        ? (snap.delivery_rejections as Record<string, unknown>[])
        : [];
      // Never re-offer an order this partner already rejected.
      return !rejections.some((r) => r && r.boy_id === userId);
    })
    .map((o) => {
      const snap = (o.address_snapshot ?? {}) as Record<string, unknown>;
      const oLat = Number(snap.lat);
      const oLng = Number(snap.lng);
      const hasOrderPos =
        Number.isFinite(oLat) && Number.isFinite(oLng) && oLat !== 0 && oLng !== 0;

      const distanceKm =
        hasPos && hasOrderPos
          ? Math.round(haversineKm(lat, lng, oLat, oLng) * 10) / 10
          : null;

      const items = Array.isArray(o.items) ? (o.items as Record<string, unknown>[]) : [];
      const itemCount = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
      const itemList = items.map((i) => {
        const product = (i.product ?? {}) as Record<string, unknown>;
        return {
          name: String(product.name ?? "Item"),
          quantity: Number(i.quantity) || 1,
          weight: i.selectedWeight ? String(i.selectedWeight) : undefined,
          image: product.image ? String(product.image) : undefined,
          unitPrice: Number(i.unitPrice ?? product.price ?? 0) || undefined,
          cut: i.selectedCut ? String(i.selectedCut) : undefined,
          cleaning: i.selectedCleaning ? String(i.selectedCleaning) : undefined,
        };
      });

      return {
        id: o.id as string,
        customerName: String(o.customer_name ?? "").trim() || "Customer",
        area: String(snap.area ?? snap.line1 ?? ""),
        landmark: snap.landmark ? String(snap.landmark) : undefined,
        // The partner needs the customer name + items to decide before accepting.
        // Phone and full street address stay hidden until the order is claimed.
        lat: hasOrderPos ? oLat : null,
        lng: hasOrderPos ? oLng : null,
        total: Number(o.total ?? 0),
        paymentStatus: (o.payment_status as "paid" | "unpaid" | "refunded") ?? "unpaid",
        itemCount,
        items: itemList,
        createdAt: o.created_at as string,
        deliverySlot: (snap.delivery_slot as string | null) ?? null,
        distanceKm,
      };
    })
    .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity))
    .slice(0, 50);

  return NextResponse.json({ available });
}
