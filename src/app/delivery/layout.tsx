"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Truck, LogOut, Package, History } from "lucide-react";
import { useDeliveryStore } from "@/store/delivery-store";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { isPageVisible } from "@/lib/page-visible";
import { useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import type { DeliveryAssignment } from "@/types";

const navLinks = [
  { href: "/delivery", icon: Package, label: "Deliveries" },
  { href: "/delivery/history", icon: History, label: "History" },
];

export default function DeliveryLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { boy, logout } = useDeliveryStore();
  const { logout: authLogout, currentUser } = useAuthStore();

  const [storesReady, setStoresReady] = useState(false);

  useEffect(() => {
    if (useDeliveryStore.persist.hasHydrated() && useAuthStore.persist.hasHydrated()) {
      setStoresReady(true);
      return;
    }
    const unsub1 = useDeliveryStore.persist.onFinishHydration(() => {
      if (useDeliveryStore.persist.hasHydrated() && useAuthStore.persist.hasHydrated()) {
        setStoresReady(true);
      }
    });
    const unsub2 = useAuthStore.persist.onFinishHydration(() => {
      if (useDeliveryStore.persist.hasHydrated() && useAuthStore.persist.hasHydrated()) {
        setStoresReady(true);
      }
    });
    return () => { unsub1(); unsub2(); };
  }, []);

  useEffect(() => {
    if (!storesReady) return;
    if (boy) return;
    if (currentUser?.role === "delivery") {
      useDeliveryStore.getState().loginAsBoy({ id: currentUser.id, name: currentUser.name, phone: currentUser.phone }, currentUser.name, currentUser.phone);
    }
  }, [storesReady, boy, currentUser]);

  // Fetch + Realtime subscriptions
  useEffect(() => {
    if (!storesReady || !boy) return;

    const cu = useAuthStore.getState().currentUser;
    const allUserIds = cu?.email
      ? useAuthStore.getState().users.filter((u) => u.email === cu.email).map((u) => u.id)
      : [];
    const knownIds = new Set([boy.id, ...allUserIds]);

    const allCurrent = useDeliveryStore.getState().assignments;
    const mine = allCurrent.filter((a) => a.deliveryBoyId && knownIds.has(a.deliveryBoyId));
    if (mine.length !== allCurrent.length) {
      useDeliveryStore.getState().setAssignments(mine);
    }

    const orderToAssignment = (o: Record<string, unknown>): DeliveryAssignment => {
      const collected = ((o.address_snapshot as Record<string, unknown>)?.payment_collected ?? null) as {
        amount?: number;
        method?: "cash" | "upi";
        at?: string;
      } | null;
      return {
      id: "da-" + crypto.randomUUID(),
      orderId: o.id as string,
      deliveryBoyId: boy.id,
      customerName: o.customer_name as string,
      customerPhone: o.customer_phone as string,
      paymentStatus: (o.payment_status as "paid" | "unpaid") ?? "unpaid",
      deliveryCode: (o.delivery_code as string) ?? undefined,
      address: {
        id: (o.id as string) + "-addr",
        label: "Delivery" as const,
        line1: ((o.address_snapshot as Record<string, unknown>)?.line1 as string) ?? "",
        line2: ((o.address_snapshot as Record<string, unknown>)?.line2 as string) ?? "",
        area: ((o.address_snapshot as Record<string, unknown>)?.area as string) ?? undefined,
        landmark: ((o.address_snapshot as Record<string, unknown>)?.landmark as string) ?? undefined,
        building: ((o.address_snapshot as Record<string, unknown>)?.building as string) ?? undefined,
        flat: ((o.address_snapshot as Record<string, unknown>)?.flat as string) ?? undefined,
        floor: ((o.address_snapshot as Record<string, unknown>)?.floor as string) ?? undefined,
        city: ((o.address_snapshot as Record<string, unknown>)?.city as string) ?? "",
        pincode: ((o.address_snapshot as Record<string, unknown>)?.pincode as string) ?? "",
        lat: (o.address_snapshot as Record<string, unknown>)?.lat as number | undefined,
        lng: (o.address_snapshot as Record<string, unknown>)?.lng as number | undefined,
        isDefault: false,
      },
      items: ((o.items as Record<string, unknown>[]) ?? []).map((i: Record<string, unknown>) => ({ product: { id: (i.product as Record<string, unknown>)?.id as string ?? "", name: (i.product as Record<string, unknown>)?.name as string ?? "", image: (i.product as Record<string, unknown>)?.image as string | undefined, price: (i.product as Record<string, unknown>)?.price as number ?? 0, weightPrices: (i.product as Record<string, unknown>)?.weightPrices as { weight: string; price: number }[] | undefined }, quantity: i.quantity as number, selectedWeight: i.selectedWeight as string | undefined, selectedCut: i.selectedCut as string | undefined, selectedCleaning: i.selectedCleaning as string | undefined, unitPrice: (i.unitPrice as number | undefined) ?? undefined })),
      total: o.total as number,
      status: ((o.delivery_status === "picked_up" || o.delivery_status === "delivered" || o.delivery_status === "accepted" ? o.delivery_status : "assigned") as "assigned" | "accepted" | "picked_up" | "delivered"),
      assignedAt: new Date().toISOString(),
      collectedAmount: typeof collected?.amount === "number" ? collected.amount : undefined,
      collectedMethod: collected?.method,
      collectedAt: collected?.at,
      };
    };

    // Initial fetch
    const fetchAssignments = () => {
      fetch("/api/delivery/orders")
        .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then((json) => {
          const allOrders: any[] = json.orders ?? [];
          const currentAssignments = useDeliveryStore.getState().assignments;
          const currentMap = new Map(currentAssignments.map((a) => [a.orderId, a]));
          const freshAssignments = allOrders
            .filter((o) => o.delivery_boy_id && knownIds.has(o.delivery_boy_id))
            .map((o) => {
              const fresh = orderToAssignment(o);
              const existing = currentMap.get(o.id);
              if (existing) {
                fresh.status = existing.status;
                fresh.deliveredAt = existing.deliveredAt;
                fresh.assignedAt = existing.assignedAt;
              }
              return fresh;
            });
          useDeliveryStore.getState().setAssignments(freshAssignments);
        })
        .catch((e) => console.warn("[delivery] fetch error:", e));
    };

    fetchAssignments();

    // Realtime subscription — fires on INSERT/UPDATE when enabled on orders table
    const sb = isSupabaseConfigured() ? supabase : null;
    let sbChannel: ReturnType<NonNullable<typeof supabase>["channel"]> | null = null;
    if (sb) {
      sbChannel = sb
        .channel("delivery-orders-" + boy.id)
        .on("postgres_changes",
          { event: "*", schema: "public", table: "orders", filter: `delivery_boy_id=eq.${boy.id}` },
          () => fetchAssignments()
        )
        .subscribe();
    }

    // Polling fallback (30s) for when Realtime isn't enabled yet
    const interval = setInterval(() => {
      if (isPageVisible()) fetchAssignments();
    }, 30000);

    return () => {
      clearInterval(interval);
      if (sbChannel && sb) sb.removeChannel(sbChannel);
    };
  }, [storesReady, boy]);

  useEffect(() => {
    if (!storesReady) return;
    if (!boy && pathname !== "/delivery/login") {
      const user = useAuthStore.getState().currentUser;
      if (user?.role !== "delivery") {
        router.push("/auth/login");
      }
    }
  }, [boy, pathname, router, storesReady]);

  if (!storesReady) return null;

  if (!boy) {
    if (pathname === "/delivery/login") return <>{children}</>;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white/5">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-fresh border-t-transparent" />
        <p className="mt-4 text-sm text-muted">Loading your deliveries...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white/5">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-surface px-3 shadow-sm backdrop-blur sm:gap-3 sm:px-4">
        <Truck className="h-5 w-5 shrink-0 text-brand-fresh-dim" />
        <div className="min-w-0 leading-none">
          <p className="truncate text-sm font-bold">{boy.name}</p>
          <p className="truncate text-[11px] text-muted">{boy.area}</p>
        </div>
        <nav className="ml-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
          {navLinks.map((l) => {
            const Icon = l.icon;
            const isActive = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors sm:px-3",
                  isActive ? "bg-brand-fresh/10 text-brand-fresh-dim" : "text-muted hover:bg-surface"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{l.label}</span>
              </Link>
            );
          })}
          <button
            onClick={() => { logout(); authLogout(); document.cookie = "sfm-auth-session=; path=/; max-age=0"; router.push("/auth/login"); }}
            className="ml-1 flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-brand-red hover:bg-brand-red/10 sm:ml-2 sm:px-3"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 p-3 sm:p-4">{children}</main>
    </div>
  );
}
