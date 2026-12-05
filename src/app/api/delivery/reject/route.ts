import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSession, getUserId, getRole } from "@/lib/api-auth";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

/**
 * Delivery partner declines an assigned order. It goes back to the unassigned
 * pool so the shop can assign someone else; the rejecting partner will not be
 * offered it again automatically. Rejection is only allowed before pickup.
 */
export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return NextResponse.json({ error: "Not configured" }, { status: 500 });

  const payload = await getSession(req);
  if (!payload) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (getRole(payload) !== "delivery") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const userId = getUserId(payload);
  if (!userId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  let body: { orderId?: string; reason?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const orderId = String(body.orderId ?? "").trim();
  const reason = String(body.reason ?? "").slice(0, 200);
  if (!orderId) return NextResponse.json({ error: "Missing orderId" }, { status: 400 });

  const { data: order, error: fetchError } = await supabaseAdmin
    .from("orders")
    .select("id, delivery_boy_id, delivery_status, status, address_snapshot")
    .eq("id", orderId)
    .maybeSingle();

  if (fetchError) {
    console.error("[delivery/reject] fetch error:", fetchError.code);
    return NextResponse.json({ error: "Could not load this order" }, { status: 500 });
  }
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.delivery_boy_id !== userId) {
    return NextResponse.json({ error: "This order is not assigned to you" }, { status: 403 });
  }

  const deliveryStatus = String(order.delivery_status ?? "");
  if (
    order.status === "cancelled" ||
    order.status === "delivered" ||
    deliveryStatus === "picked_up" ||
    deliveryStatus === "delivered"
  ) {
    return NextResponse.json(
      { error: "You can only reject an order before picking it up. Contact the shop for help." },
      { status: 409 }
    );
  }

  const { data: boy } = await supabaseAdmin
    .from("delivery_boys")
    .select("name")
    .eq("id", userId)
    .maybeSingle();
  const boyName = String((boy as { name?: string } | null)?.name ?? "Delivery partner");

  const snap = (order.address_snapshot ?? {}) as Record<string, unknown>;
  const previous = Array.isArray(snap.delivery_rejections)
    ? (snap.delivery_rejections as Record<string, unknown>[])
    : [];
  const entry = {
    boy_id: userId,
    boy_name: boyName,
    at: new Date().toISOString(),
    reason,
  };
  const rejections = [...previous.filter((r) => r && r.boy_id !== userId), entry].slice(-20);

  const { data: updated, error: updateError } = await supabaseAdmin
    .from("orders")
    .update({
      delivery_boy_id: null,
      delivery_status: "pending",
      address_snapshot: { ...snap, delivery_rejections: rejections },
    })
    .eq("id", orderId)
    .eq("delivery_boy_id", userId)
    .select("id");

  if (updateError) {
    console.error("[delivery/reject] update error:", updateError.code);
    return NextResponse.json({ error: "Could not reject this order" }, { status: 500 });
  }
  if (!updated || updated.length === 0) {
    return NextResponse.json(
      { error: "This order was already reassigned. Refresh to see the latest state." },
      { status: 409 }
    );
  }

  // Tell the shop so a replacement can be assigned quickly. Failures here must
  // never block the rejection itself.
  try {
    const { sendWhatsAppAlert } = await import("@/lib/whatsapp");
    await sendWhatsAppAlert(
      `⚠️ Delivery rejected\nOrder: ${orderId}\nPartner: ${boyName}\nReason: ${reason || "not given"}\n\nThe order is back in the unassigned pool.`
    );
  } catch {
    // ignore
  }

  return NextResponse.json({ success: true });
}
