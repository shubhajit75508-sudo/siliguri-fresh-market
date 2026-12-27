"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  Truck,
  BarChart3,
  Tag,
  Settings,
  Bell,
  Warehouse,
  IndianRupee,
  Menu,
  X,
  LogOut,
  Route,
  FileText,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useAdminStore } from "@/store/admin-store";
import { useAuthStore } from "@/store/auth-store";
import { MANAGER_ACCESS } from "@/lib/manager-access";

const adminLinks = [
  { href: "/admin", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/admin/orders", icon: ShoppingCart, label: "Orders" },
  { href: "/admin/delivered-report", icon: FileText, label: "Delivered Report" },
  { href: "/admin/products", icon: Package, label: "Products" },
  { href: "/admin/inventory", icon: Warehouse, label: "Inventory" },
  { href: "/admin/customers", icon: Users, label: "Customers" },
  { href: "/admin/delivery", icon: Truck, label: "Delivery" },
  { href: "/admin/routes", icon: Route, label: "Route Planner" },
  { href: "/admin/delivery-boys", icon: Users, label: "Delivery Boys" },
  { href: "/admin/earnings", icon: IndianRupee, label: "Earnings" },
  { href: "/admin/analytics", icon: BarChart3, label: "Analytics" },
  { href: "/admin/coupons", icon: Tag, label: "Coupons" },
  { href: "/admin/notifications", icon: Bell, label: "Notifications" },
  { href: "/admin/settings", icon: Settings, label: "Settings" },
];

// Manager portal is limited to day-to-day ops: orders, delivery board, route
// planning, and now products + inventory management. It deliberately excludes
// analytics/earnings (profit/cost) and the rest of the shop admin console.
// The single source of truth for this list lives in `src/lib/manager-access.ts`.

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { isLoggedIn, logout } = useAdminStore();
  const { currentUser, logout: authLogout } = useAuthStore();
  const checked = useRef(false);

  const role = currentUser?.role;
  const isStaff = role === "admin" || role === "manager";
  const links = role === "manager"
    ? adminLinks.filter((l) => MANAGER_ACCESS.has(l.href))
    : adminLinks;

  // Manager is denied access to the dashboard and any page outside their scope.
  const managerBanned =
    role === "manager" && (pathname === "/admin" || !MANAGER_ACCESS.has(pathname));

  // Wait for persisted stores to rehydrate before checking auth,
  // otherwise the layout redirects to login before state loads.
  const [storesReady, setStoresReady] = useState(false);

  useEffect(() => {
    useAdminStore.persist.rehydrate();
    useAuthStore.persist.rehydrate();
    const unsub1 = useAdminStore.persist.onFinishHydration(() => {
      if (useAdminStore.persist.hasHydrated() && useAuthStore.persist.hasHydrated()) {
        setStoresReady(true);
      }
    });
    const unsub2 = useAuthStore.persist.onFinishHydration(() => {
      if (useAdminStore.persist.hasHydrated() && useAuthStore.persist.hasHydrated()) {
        setStoresReady(true);
      }
    });
    // Fallback if already hydrated
    if (useAdminStore.persist.hasHydrated() && useAuthStore.persist.hasHydrated()) {
      setStoresReady(true);
    }
    return () => { unsub1(); unsub2(); };
  }, []);

  useEffect(() => {
    if (!storesReady) return;
    if (checked.current) return;
    if (!isLoggedIn || !isStaff) {
      router.push("/auth/login");
    } else if (managerBanned) {
      router.push("/admin/orders");
    }
    checked.current = true;
  }, [isLoggedIn, currentUser, pathname, router, storesReady, isStaff, managerBanned]);

  if (!storesReady) {
    return <div className="flex min-h-screen items-center justify-center bg-white/5"><p className="text-sm text-muted">Loading...</p></div>;
  }

  if (!isLoggedIn || !isStaff) {
    if (pathname === "/admin/login") return <>{children}</>;
    return <div className="flex min-h-screen items-center justify-center bg-white/5"><p className="text-sm text-muted">Redirecting...</p></div>;
  }

  if (managerBanned) {
    return <div className="flex min-h-screen items-center justify-center bg-white/5"><p className="text-sm text-muted">Redirecting...</p></div>;
  }

  return (
    <div className="flex min-h-screen bg-white/5">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 transform bg-surface border-r border-white/10 transition-transform lg:translate-x-0 lg:static",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center gap-2 border-b px-6">
          <img src="https://res.cloudinary.com/izk8f1t5/image/upload/v1791670897/WhatsApp_Image_2026-06-23_at_5.21.54_PM.jpg" alt="SFM" width={32} height={32} className="rounded-lg" />
          <div>
            <p className="text-sm font-extrabold text-foreground">SFM Admin</p>
            <p className="text-[10px] text-muted">{role === "manager" ? "Manager" : "Dashboard"}</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="ml-auto lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="space-y-1 p-4">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive =
              link.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-brand-dark text-white"
                    : "text-muted hover:bg-white/8"
                )}
              >
                <Icon className="h-4 w-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="absolute bottom-0 left-0 right-0 border-t border-white/10 p-4">
          <button
            onClick={() => { logout(); authLogout(); document.cookie = "sfm-auth-session=; path=/; max-age=0"; router.push("/auth/login"); }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-white/8"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main */}
      <div className="flex-1">
        <header className="flex h-16 items-center gap-3 border-b bg-surface px-4 sm:px-6">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="truncate text-lg font-bold text-foreground">Admin Panel</h1>
          <Link
            href="/"
            className="ml-auto shrink-0 text-sm text-brand-blue hover:underline"
          >
            ← Back to Store
          </Link>
        </header>
        <main className="p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}