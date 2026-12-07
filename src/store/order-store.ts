import { create } from "zustand";
import { devtools } from "zustand/middleware";
import type { Order, CartItem, Address, DeliveryStatus, DeliveryAssignment, DeliveryRejection } from "@/types";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/auth-store";
import { getPriceForWeight } from "@/lib/utils";

const API = "/api/admin/orders";

function mapRejections(snapshot: unknown): DeliveryRejection[] {
  const raw = (snapshot as Record<string, unknown> | null)?.delivery_rejections;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({
      boyId: String(r.boy_id ?? ""),
      boyName: String(r.boy_name ?? ""),
      at: String(r.at ?? ""),
      reason: r.reason ? String(r.reason) : undefined,
    }));
}

async function apiPut(data: Record<string, unknown>): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  try {
    const res = await fetch(API, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    if (!res.ok) { console.warn("[apiPut] PUT %s returned %d", data.id, res.status); return false; }
    return true;
  } catch (e) { console.error("[apiPut] network error:", e); return false; }
}

async function apiPost(path: string, data: Record<string, unknown>): Promise<{ ok: boolean; json?: Record<string, unknown> }> {
  if (!isSupabaseConfigured()) return { ok: true };
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    const json = await res.json();
    return { ok: res.ok, json };
  } catch { return { ok: false }; }
}

async function apiDeliveryUpdate(data: Record<string, unknown>): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  try {
    const res = await fetch("/api/delivery/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    if (!res.ok) { console.warn("[apiDeliveryUpdate] returned %d", res.status); return false; }
    return true;
  } catch (e) { console.error("[apiDeliveryUpdate] network error:", e); return false; }
}

interface OrderStats {
  totalOrders: number;
  revenueToday: number;
  ordersToday: number;
  activeDeliveries: number;
  pendingOrders: number;
}

interface OrderState {
  orders: Order[];
  ordersTotal: number;
  loaded: boolean;
  loadOrders: (limit?: number, offset?: number) => Promise<void>;
  loadUserOrders: () => Promise<void>;
  cancelOrder: (id: string) => Promise<void>;
  createOrder: (data: {
    items: CartItem[];
    total: number;
    address: Address;
    paymentMethod: string;
    paymentStatus: "paid" | "unpaid";
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    userId?: string;
    id?: string;
    subtotal?: number;
    deliveryFee?: number;
    couponDiscount?: number;
    deliverySlot?: string;
    deliveryWindow?: string;
  }) => Promise<string>;
  updateStatus: (id: string, status: Order["status"]) => Promise<void>;
  assignDeliveryBoy: (orderId: string, boyId: string, boyName: string, boyEmail?: string) => Promise<{ assignment: DeliveryAssignment } | void>;
  acceptDelivery: (orderId: string) => Promise<void>;
  pickUpDelivery: (orderId: string) => Promise<void>;
  completeDelivery: (orderId: string, method: "cash" | "upi", amount: number, ref?: string) => Promise<void>;
  cancelDelivery: (orderId: string, reason?: string) => Promise<void>;
  confirmDelivery: (orderId: string, code?: string) => Promise<void>;
  requestReturn: (orderId: string) => Promise<void>;
  approveReturn: (orderId: string) => Promise<void>;
  getStats: () => OrderStats;
  addLocalOrder: (order: Order) => void;
}

export const useOrderStore = create<OrderState>()(
  devtools(
    (set, get) => ({
        orders: [],
        ordersTotal: 0,
        loaded: false,

        addLocalOrder: (order) => {
          set((state) => {
            if (state.orders.some(o => o.id === order.id)) return state;
            return { orders: [...state.orders, order] };
          });
        },

        loadOrders: async (limit = 300, offset = 0) => {
          if (!isSupabaseConfigured()) {
            console.warn("[loadOrders] Supabase not configured, skipping remote fetch");
            set({ loaded: true });
            return;
          }
          try {
            const qs = `?limit=${limit}&offset=${offset}`;
            const res = await fetch(`/api/admin/orders${qs}`);
            if (!res.ok) throw new Error("Failed to fetch orders");
            const json = await res.json();
            const remoteOrders: Order[] = (json.orders ?? []).map((r: Record<string, unknown>) => ({
              id: r.id as string,
              items: (r.items as Order["items"]) ?? [],
              status: (r.status as Order["status"]) ?? "received",
              total: Number(r.total),
              createdAt: (r.created_at as string) ?? new Date().toISOString(),
              address: (r.address_snapshot as Order["address"]) ?? { id: "", label: "", line1: "", city: "", pincode: "", isDefault: false },
              eta: 30,
              customerName: (r.customer_name as string) ?? "",
              customerPhone: (r.customer_phone as string) ?? "",
              customerEmail: (r.customer_email as string) ?? "",
              paymentMethod: (r.payment_method as string) ?? "cod",
              paymentStatus: (r.status as string) === "delivered" ? "paid" as const : ((r.payment_status as "paid" | "unpaid") ?? "unpaid"),
              upiReference: (r.upi_reference as string) || (r.payment_id as string) || ((r.address_snapshot as Record<string, unknown>)?.payment_id as string) || undefined,
              deliveryStatus: (r.delivery_status as DeliveryStatus) ?? "pending",
              deliveryBoyId: r.delivery_boy_id as string | undefined,
              deliveryBoyName: r.delivery_boy_name as string | undefined,
              returnRequested: Boolean(r.return_requested),
              returnApproved: Boolean(r.return_approved),
              deliveryCode: (r.delivery_code as string) || ((r.address_snapshot as Record<string, unknown>)?.delivery_code as string) || "",
              collectedAmount: ((r.address_snapshot as Record<string, unknown>)?.payment_collected as { amount?: number })?.amount ?? undefined,
              collectedMethod: ((r.address_snapshot as Record<string, unknown>)?.payment_collected as { method?: "cash" | "upi" })?.method ?? undefined,
              collectedAt: ((r.address_snapshot as Record<string, unknown>)?.payment_collected as { at?: string })?.at ?? undefined,
              subtotal: ((r.address_snapshot as Record<string, unknown>)?.subtotal as number | undefined) ?? (r.subtotal as number | undefined),
              deliveryFee: ((r.address_snapshot as Record<string, unknown>)?.delivery_fee as number | undefined) ?? (r.delivery_fee as number | undefined),
              extraCharges: r.extra_charges as number | undefined,
              orderSource: r.order_source as string | undefined,
              orderNotes: r.order_notes as string | undefined,
              deliverySlot: r.delivery_slot as string | undefined,
              deliveryRejections: mapRejections(r.address_snapshot),
            }));
            const total = Number((json as { total?: number }).total) || remoteOrders.length;
            set((state) => {
              const local = state.orders;
              const mergedMap = new Map(local.map((o) => [o.id, o]));
              for (const o of remoteOrders) {
                mergedMap.set(o.id, o);
              }
              return { orders: Array.from(mergedMap.values()), ordersTotal: total, loaded: true };
            });
          } catch (e) { console.error("loadOrders failed:", e); set({ loaded: true }); }
        },

        loadUserOrders: async () => {
          if (!isSupabaseConfigured()) {
            console.warn("[loadUserOrders] Supabase not configured, skipping remote fetch");
            set({ loaded: true });
            return;
          }
          try {
            const res = await fetch("/api/orders");
            if (!res.ok) throw new Error("Failed to fetch user orders");
            let json: { orders?: Record<string, unknown>[] } = await res.json();
            // The signed session cookie may still be settling right after page load
            // (re-issued on auth-store rehydration). If a logged-in user got an empty
            // list, retry up to 2 times with increasing delay.
            if (!json.orders || json.orders.length === 0) {
              const current = useAuthStore.getState().currentUser;
              if (current) {
                for (let attempt = 0; attempt < 2; attempt++) {
                  await new Promise((r) => setTimeout(r, 1000 + attempt * 1000));
                  const retry = await fetch("/api/orders");
                  if (retry.ok) {
                    const retryJson = await retry.json();
                    if (retryJson.orders?.length) { json = retryJson; break; }
                  }
                }
              }
            }

            const userOrders: Order[] = (json.orders ?? []).map((r: Record<string, unknown>) => ({
              id: r.id as string,
              items: (r.items as Order["items"]) ?? [],
              status: (r.status as Order["status"]) ?? "received",
              total: Number(r.total),
              createdAt: (r.created_at as string) ?? new Date().toISOString(),
              address: (r.address_snapshot as Order["address"]) ?? { id: "", label: "", line1: "", city: "", pincode: "", isDefault: false },
              eta: 30,
              customerName: (r.customer_name as string) ?? "",
              customerPhone: (r.customer_phone as string) ?? "",
              customerEmail: (r.customer_email as string) ?? "",
              paymentMethod: (r.payment_method as string) ?? "cod",
              paymentStatus: (r.status as string) === "delivered" ? "paid" as const : ((r.payment_status as "paid" | "unpaid") ?? "unpaid"),
              upiReference: (r.upi_reference as string) || (r.payment_id as string) || ((r.address_snapshot as Record<string, unknown>)?.payment_id as string) || undefined,
              deliveryStatus: (r.delivery_status as DeliveryStatus) ?? "pending",
              deliveryBoyId: r.delivery_boy_id as string | undefined,
              deliveryBoyName: r.delivery_boy_name as string | undefined,
              returnRequested: Boolean(r.return_requested),
              returnApproved: Boolean(r.return_approved),
              deliveryCode: (r.delivery_code as string) || ((r.address_snapshot as Record<string, unknown>)?.delivery_code as string) || "",
              collectedAmount: ((r.address_snapshot as Record<string, unknown>)?.payment_collected as { amount?: number })?.amount ?? undefined,
              collectedMethod: ((r.address_snapshot as Record<string, unknown>)?.payment_collected as { method?: "cash" | "upi" })?.method ?? undefined,
              collectedAt: ((r.address_snapshot as Record<string, unknown>)?.payment_collected as { at?: string })?.at ?? undefined,
              subtotal: ((r.address_snapshot as Record<string, unknown>)?.subtotal as number | undefined) ?? (r.subtotal as number | undefined),
              deliveryFee: ((r.address_snapshot as Record<string, unknown>)?.delivery_fee as number | undefined) ?? (r.delivery_fee as number | undefined),
              extraCharges: r.extra_charges as number | undefined,
              orderSource: r.order_source as string | undefined,
              orderNotes: r.order_notes as string | undefined,
              deliverySlot: r.delivery_slot as string | undefined,
              deliveryRejections: mapRejections(r.address_snapshot),
            }));
            set((state) => {
              const local = state.orders;
              const mergedMap = new Map(local.map((o) => [o.id, o]));
              for (const o of userOrders) {
                mergedMap.set(o.id, o);
              }
              return { orders: Array.from(mergedMap.values()), loaded: true };
            });
          } catch (e) { console.error("loadUserOrders failed:", e); if (!get().loaded) set({ loaded: true }); }
        },

        cancelOrder: async (id) => {
          const prev = get().orders;
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === id
                ? { ...o, status: "cancelled" as Order["status"], paymentStatus: o.paymentStatus === "paid" ? "refunded" as const : o.paymentStatus }
                : o
            ),
          }));
          let ok = false;
          if (isSupabaseConfigured()) {
            try {
              const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, { method: "PUT" });
              ok = res.ok;
              if (!ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error((err as Record<string, unknown>).error as string || "Cancel failed");
              }
            } catch (e) {
              set({ orders: prev });
              throw e;
            }
          }
        },

        createOrder: async (data) => {
          const id = data.id ?? "SFM-" + crypto.randomUUID().slice(0, 8).toUpperCase();
          const createdAt = new Date().toISOString();
          const eta = 60 + Math.floor(Math.random() * 31);
          // The delivery code is generated server-side only — the client sends none.

          if (isSupabaseConfigured()) {
            try {
              const res = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id,
                  items: data.items.map((i) => ({ product: { id: i.product.id, name: i.product.name, price: i.product.price, image: i.product.image, weightPrices: i.product.weightPrices }, quantity: i.quantity, selectedWeight: i.selectedWeight, selectedCut: i.selectedCut, selectedCleaning: i.selectedCleaning })),
                  total: data.total,
                  subtotal: data.subtotal ?? data.total,
                  delivery_fee: data.deliveryFee ?? 0,
                  coupon_discount: data.couponDiscount ?? 0,
                  status: "received",
                  payment_method: data.paymentMethod,
                  payment_status: data.paymentStatus,
                  customer_name: data.customerName,
                  customer_phone: data.customerPhone,
                  customer_email: data.customerEmail,
                  address_snapshot: data.address as unknown as Record<string, unknown>,
                  created_at: createdAt,
                  eta,
                  delivery_status: "pending",
                  user_id: data.userId ?? null,
                  delivery_slot: data.deliverySlot ?? null,
                  delivery_window: data.deliveryWindow ?? null,
                }),
              });
              if (!res.ok) {
                const errBody = await res.text();
                let message = `Order failed (${res.status})`;
                try {
                  const j = JSON.parse(errBody) as { error?: string };
                  if (j.error) message = String(j.error);
                } catch {
                  // non-JSON error body — keep generic message
                }
                console.error("Order DB create failed:", res.status, errBody);
                throw new Error(message);
              }
            } catch (e) {
              console.error("Order DB error:", e);
              throw e;
            }
          }

          set((state) => ({
            orders: [...state.orders, {
              id,
              items: data.items,
              status: "received" as Order["status"],
              total: data.total,
              createdAt,
              address: data.address,
              eta,
              customerName: data.customerName,
              customerPhone: data.customerPhone,
              customerEmail: data.customerEmail,
              paymentMethod: data.paymentMethod,
              paymentStatus: data.paymentStatus,
              deliveryStatus: "pending" as DeliveryStatus,
              userId: data.userId,
            }],
          }));
          return id;
        },

        updateStatus: async (id, status) => {
          const prev = get().orders;
          const isDelivered = status === "delivered";
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === id ? { ...o, status, ...(isDelivered ? { paymentStatus: "paid" as const, deliveredAt: new Date().toISOString() } : {}) } : o
            ),
          }));
          const payload: Record<string, unknown> = { id, status };
          if (isDelivered) payload.payment_status = "paid";
          const ok = await apiPut(payload);
          if (!ok) set({ orders: prev });
        },

        assignDeliveryBoy: async (orderId, boyId, boyName, boyEmail) => {
          const order = get().orders.find((o) => o.id === orderId);
          if (!order) return;

          const prev = get().orders;
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId
                ? { ...o, deliveryBoyId: boyId, deliveryBoyName: boyName, deliveryStatus: "assigned" as DeliveryStatus }
                : o
            ),
          }));

          const ok = await apiPut({ id: orderId, delivery_boy_id: boyId, delivery_boy_email: boyEmail, delivery_boy_name: boyName, delivery_status: "assigned" });
          if (!ok) {
            set({ orders: prev });
            return;
          }

          return {
            assignment: {
              id: "da-" + Date.now(),
              orderId,
              deliveryBoyId: boyId,
              customerName: order.customerName,
              customerPhone: order.customerPhone,
              paymentStatus: order.paymentStatus,
              deliveryCode: order.deliveryCode,
              address: {
                id: order.id + "-addr",
                label: "Delivery",
                line1: order.address.line1,
                line2: order.address.line2,
                area: order.address.area,
                landmark: order.address.landmark,
                building: order.address.building,
                flat: order.address.flat,
                floor: order.address.floor,
                city: order.address.city,
                pincode: order.address.pincode,
                lat: order.address.lat,
                lng: order.address.lng,
                isDefault: false,
              },
              items: order.items.map((i) => ({ product: { id: i.product.id, name: i.product.name, image: i.product.image, price: i.product.price, weightPrices: i.product.weightPrices }, quantity: i.quantity, selectedWeight: i.selectedWeight, selectedCut: i.selectedCut, selectedCleaning: i.selectedCleaning, unitPrice: getPriceForWeight(i.product.price, i.selectedWeight, i.product.weightPrices) })),
              total: order.total,
              status: "assigned" as const,
              assignedAt: new Date().toISOString(),
            },
          };
        },

        acceptDelivery: async (orderId) => {
          const prev = get().orders;
          const order = prev.find((o) => o.id === orderId);
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId ? { ...o, deliveryStatus: "accepted" as DeliveryStatus } : o
            ),
          }));
          const ok = await apiDeliveryUpdate({ orderId, deliveryStatus: "accepted", customerEmail: order?.customerEmail || "" });
          if (!ok) set({ orders: prev });
        },

        pickUpDelivery: async (orderId) => {
          const prev = get().orders;
          const order = prev.find((o) => o.id === orderId);
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId ? { ...o, deliveryStatus: "picked_up" as DeliveryStatus, status: "out_for_delivery" as Order["status"] } : o
            ),
          }));
          const ok = await apiDeliveryUpdate({ orderId, deliveryStatus: "picked_up", status: "out_for_delivery", customerEmail: order?.customerEmail || "" });
          if (!ok) set({ orders: prev });
        },

        completeDelivery: async (orderId, method, amount, ref) => {
          const prev = get().orders;
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId
                ? { ...o, deliveryStatus: "delivered" as DeliveryStatus, status: "delivered" as Order["status"], paymentStatus: "paid" as const, deliveredAt: new Date().toISOString() }
                : o
            ),
          }));
          try {
            const res = await fetch("/api/delivery/complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId, method, amount, ref: ref ?? null }),
            });
            if (!res.ok) {
              const err = await res.json();
              throw new Error(err.error || "Completion failed");
            }
          } catch (e) {
            set({ orders: prev });
            throw e;
          }
        },

        cancelDelivery: async (orderId, reason) => {
          const prev = get().orders;
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId
                ? { ...o, status: "cancelled" as Order["status"], deliveryStatus: "cancelled" as DeliveryStatus, paymentStatus: o.paymentStatus === "paid" ? "refunded" as const : o.paymentStatus }
                : o
            ),
          }));
          try {
            const res = await fetch("/api/delivery/cancel", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId, reason: reason ?? null }),
            });
            if (!res.ok) {
              const err = await res.json();
              throw new Error(err.error || "Cancellation failed");
            }
          } catch (e) {
            set({ orders: prev });
            throw e;
          }
        },

        confirmDelivery: async (orderId, _code) => {
          const prev = get().orders;
          try {
            if (isSupabaseConfigured()) {
              const res = await fetch("/api/delivery/confirm", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId }),
              });
              if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Confirmation failed");
              }
            }
            set((state) => ({
              orders: state.orders.map((o) =>
                o.id === orderId
                  ? { ...o, deliveryStatus: "delivered" as DeliveryStatus, status: "delivered" as Order["status"], paymentStatus: o.paymentMethod === "cod" ? "paid" as const : o.paymentStatus, deliveredAt: new Date().toISOString() }
                  : o
              ),
            }));
          } catch (e) {
            set({ orders: prev });
            throw e;
          }
        },

        requestReturn: async (orderId) => {
          const prev = get().orders;
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId ? { ...o, returnRequested: true } : o
            ),
          }));
          const ok = await apiPut({ id: orderId, return_requested: true });
          if (!ok) set({ orders: prev });
        },

        approveReturn: async (orderId) => {
          const prev = get().orders;
          set((state) => ({
            orders: state.orders.map((o) =>
              o.id === orderId ? { ...o, returnApproved: true } : o
            ),
          }));
          const ok = await apiPut({ id: orderId, return_approved: true });
          if (!ok) set({ orders: prev });
        },

        getStats: () => {
          const orders = get().orders;
          const today = new Date().toDateString();
          const todayOrders = orders.filter((o) => new Date(o.createdAt).toDateString() === today);
          const revenueToday = todayOrders.filter((o) => o.status === "delivered").reduce((sum, o) => sum + o.total, 0);
          return {
            totalOrders: orders.length,
            revenueToday,
            ordersToday: todayOrders.length,
            activeDeliveries: orders.filter((o) => o.deliveryStatus === "assigned" || o.deliveryStatus === "accepted" || o.deliveryStatus === "picked_up").length,
            pendingOrders: orders.filter((o) => o.status === "received").length,
          };
        },
      }),
      { name: "OrderStore" }
  )
);