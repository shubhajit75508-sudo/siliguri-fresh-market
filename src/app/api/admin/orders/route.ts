import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendOrderConfirmation, sendDeliveryUpdate } from "@/lib/email";
import { requireAuth } from "@/lib/api-auth";
import { sendPushToUser } from "@/lib/push";
import { getPriceForWeight } from "@/lib/utils";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function GET(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });

  // Self-heal: fix any delivered orders that still say unpaid
  await supabaseAdmin
    .from("orders")
    .update({ payment_status: "paid" })
    .eq("status", "delivered")
    .neq("payment_status", "paid");

  // Admin screens only need recent orders. The old query pulled every order
  // (~1,400 rows) on each load and 60s poll, which made mobile usable only
  // after a long wait. `?limit=all` is available for explicit full loads.
  const { searchParams } = new URL(req.url);
  const limitParam = searchParams.get("limit");
  const offsetParam = searchParams.get("offset");
  const limit = Math.min(Math.max(Number(limitParam) || 300, 1), 1000);
  const offset = Math.max(Number(offsetParam) || 0, 0);

  const query = supabaseAdmin
    .from("orders")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) return NextResponse.json({ error: "Order operation failed" }, { status: 500 });
  return NextResponse.json({ orders: data ?? [], total: count ?? data?.length ?? 0 });
}

async function resolveBoyId(supabaseAdmin: any, boyId: string, boyEmail?: string): Promise<string> {
  if (!boyId.startsWith("auth-") || !boyEmail) return boyId;
  try {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers();
    if (error || !data?.users) return boyId;
    const user = data.users.find((u: { email: string }) => u.email === boyEmail);
    if (user) return user.id;
  } catch {}
  return boyId;
}

export async function PUT(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });

  const body = await req.json();
  const { id, ...updates } = body;

  const dbUpdates: Record<string, unknown> = {};
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.payment_status !== undefined) dbUpdates.payment_status = updates.payment_status;
  if (updates.delivery_status !== undefined) dbUpdates.delivery_status = updates.delivery_status;

  // Auto-mark as paid when order is delivered
  if (dbUpdates.status === "delivered") {
    dbUpdates.payment_status = "paid";
    dbUpdates.delivered_at = new Date().toISOString();
  }
  if (updates.delivery_boy_id !== undefined) {
    dbUpdates.delivery_boy_id = await resolveBoyId(supabaseAdmin, updates.delivery_boy_id, updates.delivery_boy_email);
  }
  if (updates.return_requested !== undefined) dbUpdates.return_requested = updates.return_requested;
  if (updates.return_approved !== undefined) dbUpdates.return_approved = updates.return_approved;

  // If cancelling while assigned to a delivery boy, also clear delivery fields
  if (dbUpdates.status === "cancelled") {
    dbUpdates.delivery_boy_id = null;
    dbUpdates.delivery_status = "cancelled";
  }

  const { error } = await supabaseAdmin.from("orders").update(dbUpdates).eq("id", id);
  if (error) return NextResponse.json({ error: "Order operation failed" }, { status: 500 });

  // Restore product stock when order is cancelled
  if (dbUpdates.status === "cancelled") {
    try {
      const { data: order } = await supabaseAdmin.from("orders").select("items").eq("id", id).single();
      if (order?.items && Array.isArray(order.items)) {
        for (const item of order.items as any[]) {
          const productId = item.product?.id || item.productId;
          const quantity = item.quantity || 1;
          if (productId) {
            // Get current stock and increment
            const { data: product } = await supabaseAdmin.from("products").select("stock").eq("id", productId).maybeSingle();
            const currentStock = (product?.stock ?? 0) + quantity;
            await supabaseAdmin.from("products").update({
              stock: currentStock,
              in_stock: currentStock > 0,
            }).eq("id", productId);
          }
        }
      }
    } catch (e) {
      console.error("Failed to restore stock on cancel:", e);
    }
  }

  if (dbUpdates.delivery_status && body.customer_email) {
    sendDeliveryUpdate({
      email: body.customer_email,
      name: body.customer_name ?? "",
      orderId: id,
      status: dbUpdates.delivery_status as string,
    });
  }

  // Web push on high-urgency delivery milestones (best-effort)
  if (dbUpdates.delivery_status && ["accepted", "picked_up", "out_for_delivery", "delivered"].includes(dbUpdates.delivery_status as string)) {
    try {
      const { data: ord } = await supabaseAdmin.from("orders").select("user_id").eq("id", id).maybeSingle();
      if (ord?.user_id) {
        const messages: Record<string, { title: string; body: string }> = {
          accepted: { title: "Order accepted", body: `A delivery partner picked up order ${id}.` },
          picked_up: { title: "Order on the way 🛵", body: `Order ${id} is out for delivery.` },
          out_for_delivery: { title: "Out for delivery 🛵", body: `Order ${id} is on the way to you.` },
          delivered: { title: "Order delivered 🎉", body: `Order ${id} was delivered. Enjoy!` },
        };
        const msg = messages[dbUpdates.delivery_status as string];
        if (msg) await sendPushToUser(supabaseAdmin, ord.user_id as string, { title: msg.title, body: msg.body, url: `/track/${id}` });
      }
    } catch (e) {
      console.error("[push] admin status notify failed:", e);
    }
  }

  return NextResponse.json({ success: true });
}

export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });

  const auth = await requireAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  const total = Number(body.total);
  if (!Number.isFinite(total) || total <= 0 || total > 500000) {
    return NextResponse.json({ error: "Invalid order total" }, { status: 400 });
  }

  // payment_status is set by the server only — admins confirm payments manually
  // For manual (WhatsApp/call/offline) orders a delivery code is generated here.
  const deliveryCode = body.delivery_code || String(Math.floor(1000 + Math.random() * 9000));
  const { error } = await supabaseAdmin.from("orders").upsert({
    id: body.id,
    user_id: body.user_id ?? null,
    items: body.items ?? [],
    total,
    status: body.status ?? "received",
    delivery_status: body.delivery_status ?? "pending",
    payment_method: body.payment_method ?? "cod",
    payment_status: "unpaid",
    address_snapshot: body.address_snapshot ?? {},
    customer_name: body.customer_name ?? "",
    customer_phone: body.customer_phone ?? "",
    customer_email: body.customer_email ?? "",
    delivery_boy_id: body.delivery_boy_id ?? null,
    delivery_code: deliveryCode,
    return_requested: body.return_requested ?? false,
    return_approved: body.return_approved ?? false,
    subtotal: body.subtotal ?? body.total ?? 0,
    delivery_fee: body.delivery_fee ?? 0,
    discount: body.coupon_discount ?? body.discount ?? 0,
    extra_charges: body.extra_charges ?? 0,
    order_source: body.order_source ?? "site",
    order_notes: body.order_notes ?? "",
    delivery_slot: body.delivery_slot ?? null,
    delivery_window: body.delivery_window ?? null,
    created_at: body.created_at ?? new Date().toISOString(),
    eta: body.eta ?? 30,
  });
  if (error) return NextResponse.json({ error: "Order operation failed" }, { status: 500 });

  if (body.customer_email) {
    sendOrderConfirmation({
      email: body.customer_email,
      name: body.customer_name ?? "",
      orderId: body.id,
      total: body.total ?? 0,
      items: (body.items ?? []).map((i: { product?: { name: string; price: number; weightPrices?: { weight: string; price: number }[] }; quantity: number; selectedWeight?: string; unitPrice?: number }) => {
        const unitPrice = (typeof i.unitPrice === "number" && i.unitPrice > 0)
          ? i.unitPrice
          : getPriceForWeight(i.product?.price ?? 0, i.selectedWeight, i.product?.weightPrices);
        return {
          name: i.product?.name ?? "Item",
          quantity: i.quantity,
          price: unitPrice,
        };
      }),
      deliveryAddress: typeof body.address_snapshot === "object" ? (body.address_snapshot as Record<string, string>)?.line1 ?? "" : "",
      eta: body.eta ?? 30,
    });
  }

  return NextResponse.json({ success: true });
}
