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
 * Self-assign: a delivery partner accepts an unassigned order.
 * The update is atomic (only succeeds while delivery_boy_id is still null), so
 * two partners tapping Accept at the same moment cannot both win.
 */
export async function POST(req: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return NextResponse.json({ error: "Not configured" }, { status: 500 });

  const payload = await getSession(req);
  if (!payload) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (getRole(payload) !== "delivery") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const userId = getUserId(payload);
  if (!userId) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  let body: { orderId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return NextResponse.json({ error: "Missing orderId" }, { status: 400 });

  const { data: boy } = await supabaseAdmin
    .from("delivery_boys")
    .select("id, name, is_active, max_active_orders")
    .eq("id", userId)
    .maybeSingle();

  if (boy && boy.is_active === false) {
    return NextResponse.json({ error: "Your account is inactive — contact the shop" }, { status: 403 });
  }

  const maxActive = Number((boy as { max_active_orders?: number } | null)?.max_active_orders ?? 5);

  const { count } = await supabaseAdmin
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("delivery_boy_id", userId)
    .neq("status", "cancelled")
    .in("delivery_status", ["assigned", "accepted", "picked_up"]);

  if ((count ?? 0) >= maxActive) {
    return NextResponse.json(
      { error: `You already have ${count} active orders (limit ${maxActive}). Finish one before accepting another.` },
      { status: 409 }
    );
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from("orders")
    .update({ delivery_boy_id: userId, delivery_status: "accepted" })
    .eq("id", orderId)
    .is("delivery_boy_id", null)
    .eq("status", "received")
    .select("id")
    .maybeSingle();

  if (updateError) {
    console.error("[delivery/claim] update error:", updateError.code);
    return NextResponse.json({ error: "Could not accept this order" }, { status: 500 });
  }

  if (!updated) {
    return NextResponse.json(
      { error: "This order was just taken by another partner." },
      { status: 409 }
    );
  }

  return NextResponse.json({ success: true });
}
