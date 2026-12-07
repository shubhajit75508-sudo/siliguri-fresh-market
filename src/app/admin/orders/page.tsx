"use client";

import { useState, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPrice, getItemUnitPrice } from "@/lib/utils";
import { useOrderStore } from "@/store/order-store";
import { useDeliveryStore } from "@/store/delivery-store";
import { getAllProducts } from "@/lib/data";
import { useQuery } from "@tanstack/react-query";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/toaster";
import type { Product } from "@/types";
import { Eye, X, RotateCcw, Truck, Loader2, CheckCircle, XCircle, MapPin, Phone, User, Package, ImageIcon, Download, Filter, AlertTriangle, Plus, Check, Star } from "lucide-react";
import dynamic from "next/dynamic";
import { loadRegularPhones, persistRegularPhones, loadConfirmedOrders, persistConfirmedOrders, loadPackedOrders, persistPackedOrders, normalizePhone, telHref } from "@/lib/regular-customers";
import { isPageVisible } from "@/lib/page-visible";

const ManualOrderModal = dynamic(() => import("@/components/admin/manual-order-modal"), { ssr: false });
const PicklistView = dynamic(() => import("@/components/admin/picklist-view"), { ssr: false });

const statusColors: Record<string, "default" | "blue" | "fresh" | "orange" | "red"> = {
  received: "default",
  out_for_delivery: "blue",
  delivered: "fresh",
  cancelled: "red",
};

const paymentBadge: Record<string, "fresh" | "orange" | "red"> = {
  paid: "fresh",
  unpaid: "orange",
  refunded: "red",
};

function getPaymentStatus(order: { status: string; paymentStatus: string }) {
  if (order.status === "delivered") return "paid";
  return order.paymentStatus;
}

const paymentMethodLabels: Record<string, string> = {
  upi: "UPI",
  cod: "COD",
};

const tabs = ["all", "received", "out_for_delivery", "delivered", "cancelled"] as const;

export default function AdminOrdersPage() {
  const { orders, ordersTotal, loaded, loadOrders, updateStatus, assignDeliveryBoy, approveReturn, cancelOrder } = useOrderStore();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<string>("all");
  const [selectedOrder, setSelectedOrder] = useState<typeof orders[number] | null>(null);
  const [returnModal, setReturnModal] = useState<typeof orders[number] | null>(null);
  const [assignModal, setAssignModal] = useState<typeof orders[number] | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [showManualOrder, setShowManualOrder] = useState(false);
  const [showPicklist, setShowPicklist] = useState(false);
  const [confirmOrder, setConfirmOrder] = useState<typeof orders[number] | null>(null);
  const [regulars, setRegulars] = useState<Set<string>>(() => loadRegularPhones());
  const [confirmedOrders, setConfirmedOrders] = useState<Set<string>>(() => loadConfirmedOrders());
  const [packedOrders, setPackedOrders] = useState<Set<string>>(() => loadPackedOrders());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<string>("");
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [showExportFilters, setShowExportFilters] = useState(false);
  const [exportDateFrom, setExportDateFrom] = useState("");
  const [exportDateTo, setExportDateTo] = useState("");
  const [exportPaymentMethod, setExportPaymentMethod] = useState("");
  const [exportPaymentStatus, setExportPaymentStatus] = useState("");
  const [exportMinTotal, setExportMinTotal] = useState("");
  const [exportMaxTotal, setExportMaxTotal] = useState("");
  const [exportCustomerSearch, setExportCustomerSearch] = useState("");
  // Mobile devices choke on a 500-row × 9-column table. Render a page at a
  // time and let the admin ask for more.
  const PAGE_SIZE = 25;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const { data: allProducts } = useQuery({
    queryKey: ["products", "all"],
    queryFn: getAllProducts,
    enabled: isSupabaseConfigured(),
  });

  const productMap = new Map(allProducts?.map((p) => [p.id, p]) ?? []);

  const deliveryBoys = useDeliveryStore((s) => s.deliveryBoys);
  const boyNameFor = (boyId?: string | null) =>
    boyId ? deliveryBoys.find((b) => b.id === boyId)?.name ?? "Partner" : "Unassigned";

  useEffect(() => { loadOrders(); }, [loadOrders]);
  useEffect(() => { useDeliveryStore.getState().loadBoys(); }, []);
  useEffect(() => {
    if (!loaded) return;
    // Pause when the tab is hidden and poll half as often — this page is
    // usually left open all day and every poll is a serverless invocation.
    const interval = setInterval(() => {
      if (isPageVisible()) loadOrders();
    }, 60000);
    return () => clearInterval(interval);
  }, [loaded, loadOrders]);

  const isOutForDelivery = (o: typeof orders[number]) =>
    o.status === "out_for_delivery" || (o.status === "received" && !!o.deliveryBoyId);
  const canReassign = (o: typeof orders[number]) =>
    !!o.deliveryBoyId &&
    o.deliveryStatus === "assigned" &&
    o.status !== "delivered" &&
    o.status !== "cancelled";

  const toggleRegular = (phone: string) => {
    setRegulars((prev) => {
      const next = new Set(prev);
      const norm = normalizePhone(phone);
      if (next.has(norm)) next.delete(norm);
      else next.add(norm);
      persistRegularPhones(next);
      return next;
    });
  };

  const toggleConfirmed = (id: string) => {
    setConfirmedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      persistConfirmedOrders(next);
      return next;
    });
  };

  const togglePacked = (id: string) => {
    setPackedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      persistPackedOrders(next);
      return next;
    });
  };
  const filtered = activeTab === "all"
    ? orders
    : activeTab === "out_for_delivery"
      ? orders.filter(isOutForDelivery)
      : orders.filter((o) => o.status === activeTab);
  const visibleOrders = filtered.slice(0, visibleCount);

  if (!loaded) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-light" /></div>;
  }

  if (showPicklist) {
    return <PicklistView orders={orders} onBack={() => setShowPicklist(false)} />;
  }

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold">Orders</h2>
          <p className="text-sm text-muted">
            {orders.length < ordersTotal ? `${orders.length} of ${ordersTotal} loaded` : `${ordersTotal} total`} · {orders.filter((o) => o.status === "received" && !o.deliveryBoyId).length} pending · {orders.filter((o) => o.status === "received" && !o.deliveryBoyId).reduce((n, o) => n + o.items.reduce((m, i) => m + (i.quantity || 1), 0), 0)} items to pack
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {orders.length < ordersTotal && (
            <Button variant="outline" onClick={() => loadOrders(300, orders.length)}>
              <Download className="mr-1 h-4 w-4" /> Load older
            </Button>
          )}
          <Button variant="outline" onClick={() => setShowPicklist(true)}>
            <Package className="mr-1 h-4 w-4" /> To Pack
          </Button>
          <Button onClick={() => setShowManualOrder(true)} className="bg-brand-fresh hover:bg-brand-fresh/90">
            <Plus className="mr-1 h-4 w-4" /> New Order
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-4 flex gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => { setActiveTab(tab); setVisibleCount(PAGE_SIZE); }}
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors capitalize ${
              activeTab === tab ? "bg-brand-dark text-white" : "bg-white/8 text-muted hover:bg-gray-200"
            }`}
          >
            {tab.replace(/_/g, " ")} ({tab === "all" ? orders.length : tab === "out_for_delivery" ? orders.filter(isOutForDelivery).length : orders.filter((o) => o.status === tab).length})
          </button>
        ))}
        <button
          onClick={() => setShowExportFilters((v) => !v)}
          className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
            showExportFilters || exportDateFrom || exportDateTo || exportPaymentMethod || exportPaymentStatus || exportMinTotal || exportMaxTotal || exportCustomerSearch
              ? "border-brand-dark bg-brand-dark text-white"
              : "border-border text-muted hover:bg-white/8"
          }`}
        >
          <Filter className="mr-1 inline h-3 w-3" /> Filters
        </button>
        <button
          onClick={() => {
            const tabLabel = activeTab === "all" ? "all" : activeTab.replace(/_/g, "-");
            let csvRows = filtered;
            if (exportDateFrom) {
              const from = new Date(exportDateFrom);
              from.setHours(0, 0, 0, 0);
              csvRows = csvRows.filter((o) => new Date(o.createdAt) >= from);
            }
            if (exportDateTo) {
              const to = new Date(exportDateTo);
              to.setHours(23, 59, 59, 999);
              csvRows = csvRows.filter((o) => new Date(o.createdAt) <= to);
            }
            if (exportPaymentMethod) {
              csvRows = csvRows.filter((o) => o.paymentMethod === exportPaymentMethod);
            }
            if (exportPaymentStatus) {
              csvRows = csvRows.filter((o) => getPaymentStatus(o) === exportPaymentStatus);
            }
            if (exportMinTotal) {
              const min = Number(exportMinTotal);
              csvRows = csvRows.filter((o) => o.total >= min);
            }
            if (exportMaxTotal) {
              const max = Number(exportMaxTotal);
              csvRows = csvRows.filter((o) => o.total <= max);
            }
            if (exportCustomerSearch) {
              const q = exportCustomerSearch.toLowerCase();
              csvRows = csvRows.filter((o) => o.customerName.toLowerCase().includes(q) || o.customerPhone.includes(q));
            }
            const safe = (v: string) => `"${v.replace(/"/g, '""')}"`;
            const header = "Order ID,Customer,Phone,Email,Payment Method,Payment Status,Status,Delivery Status,Delivery Boy,Items Qty,Item Details,Total,Order Date,Area,Landmark,Building/Flat,City,Pincode";
            const rows = csvRows.map((o) =>
              [
                o.id,
                safe(o.customerName),
                o.customerPhone,
                o.customerEmail,
                o.paymentMethod,
                o.paymentStatus,
                o.status,
                o.deliveryStatus || "",
                o.deliveryBoyName || "",
                o.items.reduce((n, i) => n + i.quantity, 0),
                safe(o.items.map((i) => `${i.product.name} ×${i.quantity}${i.selectedWeight ? ` (${i.selectedWeight})` : ""}`).join("; ")),
                o.total,
                new Date(o.createdAt).toLocaleDateString(),
                o.address.area || "",
                o.address.landmark || "",
                [o.address.building, o.address.flat && `Flat ${o.address.flat}`, o.address.floor && `Floor ${o.address.floor}`].filter(Boolean).join(", "),
                o.address.city,
                o.address.pincode,
              ].join(",")
            );
            const csv = [header, ...rows].join("\n");
            const blob = new Blob([csv], { type: "text/csv" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            const dateSuffix = new Date().toISOString().slice(0, 10);
            const fromSuffix = exportDateFrom ? `-from-${exportDateFrom}` : "";
            const toSuffix = exportDateTo ? `-to-${exportDateTo}` : "";
            a.download = `orders-${tabLabel}${fromSuffix}${toSuffix}-${dateSuffix}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="ml-auto shrink-0 rounded-full border border-border px-4 py-1.5 text-xs font-semibold text-muted hover:bg-white/8"
        >
          <Download className="mr-1 inline h-3 w-3" /> Export CSV
        </button>
      </div>

      {showExportFilters && (
        <div className="mt-3 space-y-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted whitespace-nowrap">From:</label>
              <input
                type="date"
                value={exportDateFrom}
                onChange={(e) => setExportDateFrom(e.target.value)}
                className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted whitespace-nowrap">To:</label>
              <input
                type="date"
                value={exportDateTo}
                onChange={(e) => setExportDateTo(e.target.value)}
                className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
              />
            </div>
            <div className="flex gap-1">
              {["Today", "Last 7", "Last 30"].map((label) => (
                <button
                  key={label}
                  onClick={() => {
                    const to = new Date();
                    const from = new Date();
                    if (label === "Today") {
                      from.setHours(0, 0, 0, 0);
                    } else if (label === "Last 7") {
                      from.setDate(from.getDate() - 6);
                    } else {
                      from.setDate(from.getDate() - 29);
                    }
                    setExportDateFrom(from.toISOString().slice(0, 10));
                    setExportDateTo(to.toISOString().slice(0, 10));
                  }}
                  className="rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-muted hover:bg-white/8"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted whitespace-nowrap">Payment:</label>
              <select
                value={exportPaymentMethod}
                onChange={(e) => setExportPaymentMethod(e.target.value)}
                className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
              >
                <option value="">All</option>
                <option value="cod">COD</option>
                <option value="upi">UPI</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted whitespace-nowrap">Status:</label>
              <select
                value={exportPaymentStatus}
                onChange={(e) => setExportPaymentStatus(e.target.value)}
                className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
              >
                <option value="">All</option>
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted whitespace-nowrap">Total:</label>
              <input
                type="number"
                placeholder="Min"
                value={exportMinTotal}
                onChange={(e) => setExportMinTotal(e.target.value)}
                className="w-20 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
              />
              <span className="text-xs text-muted">—</span>
              <input
                type="number"
                placeholder="Max"
                value={exportMaxTotal}
                onChange={(e) => setExportMaxTotal(e.target.value)}
                className="w-20 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-muted whitespace-nowrap">Customer:</label>
              <input
                type="text"
                placeholder="Name or phone"
                value={exportCustomerSearch}
                onChange={(e) => setExportCustomerSearch(e.target.value)}
                className="w-40 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none focus:border-brand-dark"
              />
            </div>
            <button
              onClick={() => {
                setExportDateFrom(""); setExportDateTo(""); setExportPaymentMethod(""); setExportPaymentStatus("");
                setExportMinTotal(""); setExportMaxTotal(""); setExportCustomerSearch("");
              }}
              className="text-xs text-muted hover:text-foreground underline"
            >
              Clear all
            </button>
          </div>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-brand-fresh/30 bg-brand-fresh/5 px-4 py-2.5">
          <span className="text-sm font-medium">{selectedIds.size} selected</span>
          <select
            value={bulkAction}
            onChange={(e) => setBulkAction(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm outline-none"
          >
            <option value="">Bulk action...</option>
            <option value="delivered">Mark Delivered</option>
            <option value="cancelled">Mark Cancelled</option>
          </select>
          <button
            onClick={() => { if (bulkAction) setBulkConfirm(true); }}
            disabled={!bulkAction || bulkProcessing}
            className="rounded-lg bg-brand-dark px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {bulkProcessing ? (
              <><Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> Processing...</>
            ) : "Apply"}
          </button>
          <button onClick={() => setSelectedIds(new Set())} className="ml-auto text-xs text-muted hover:text-foreground">
            Clear
          </button>
        </div>
      )}

      {bulkConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setBulkConfirm(false)}>
          <div className="mx-4 w-full max-w-sm rounded-2xl bg-surface p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold">Bulk Update</h3>
            <p className="mt-2 text-sm text-muted">
              Mark <span className="font-semibold text-foreground">{selectedIds.size} orders</span> as <span className="font-semibold text-foreground capitalize">{bulkAction}</span>?
            </p>
            <div className="mt-6 flex gap-3">
              <Button variant="default" disabled={bulkProcessing} onClick={async () => {
                setBulkProcessing(true);
                let count = 0;
                for (const id of selectedIds) {
                  try {
                    await updateStatus(id, bulkAction as "delivered" | "cancelled");
                    count++;
                  } catch { /* skip failed */ }
                }
                setBulkProcessing(false);
                setBulkConfirm(false);
                setSelectedIds(new Set());
                setBulkAction("");
                toast.add(`${count}/${selectedIds.size} orders updated`);
              }}>
                {bulkProcessing ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                Confirm
              </Button>
              <Button variant="outline" onClick={() => setBulkConfirm(false)}>Cancel</Button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 overflow-x-auto rounded-xl border bg-surface shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-white/5 text-left">
              <th className="px-4 py-3">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && selectedIds.size === filtered.length}
                  onChange={() => {
                    if (selectedIds.size === filtered.length) setSelectedIds(new Set());
                    else setSelectedIds(new Set(filtered.map((o) => o.id)));
                  }}
                  className="h-4 w-4 rounded border-border accent-brand-dark"
                />
              </th>
              <th className="hidden px-4 py-3 font-medium text-muted md:table-cell">Order ID</th>
              <th className="px-4 py-3 font-medium text-muted">Customer</th>
              <th className="hidden px-4 py-3 font-medium text-muted sm:table-cell">Items</th>
              <th className="px-4 py-3 font-medium text-muted">Total</th>
              <th className="px-4 py-3 font-medium text-muted">Payment</th>
              <th className="px-4 py-3 font-medium text-muted">Status</th>
              <th className="px-4 py-3 font-medium text-muted">Delivery</th>
              <th className="px-4 py-3 font-medium text-muted">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-muted-light">No orders yet.</td></tr>
            ) : (
              visibleOrders.map((order) => (
                <tr key={order.id} className="border-b hover:bg-white/5">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(order.id)}
                      onChange={() => {
                        const next = new Set(selectedIds);
                        if (next.has(order.id)) next.delete(order.id);
                        else next.add(order.id);
                        setSelectedIds(next);
                      }}
                      className="h-4 w-4 rounded border-border accent-brand-dark"
                    />
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-xs font-medium md:table-cell">{order.id}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{order.customerName}</p>
                    <p className="text-xs text-muted">{order.customerPhone}</p>
                    <p className="font-mono text-[10px] text-muted md:hidden">{order.id}</p>
                    {regulars.has(normalizePhone(order.customerPhone)) && (
                      <p className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                        <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Regular
                      </p>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">{order.items.reduce((n, i) => n + i.quantity, 0)} items</td>
                  <td className="px-4 py-3 font-medium">{formatPrice(order.total)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium">{paymentMethodLabels[order.paymentMethod] || order.paymentMethod}</span>
                      <Badge variant={paymentBadge[getPaymentStatus(order)] ?? "orange"}>
                        {getPaymentStatus(order) === "paid" ? "Paid ✓" : "Unpaid"}
                      </Badge>
                      {order.upiReference && (
                        <span className="text-[10px] font-mono text-muted" title="UPI Reference">Ref: {order.upiReference}</span>
                      )}
                      {order.paymentMethod === "upi" && order.paymentStatus === "unpaid" && order.upiReference && (
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch("/api/admin/payment", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ order_id: order.id }),
                              });
                              if (res.ok) {
                                loadOrders();
                                toast.add("Payment confirmed!", "success");
                              } else {
                                toast.add("Failed to confirm payment", "error");
                              }
                            } catch {
                              toast.add("Failed to confirm payment", "error");
                            }
                          }}
                          className="mt-1 rounded-lg bg-[#2D7D3A] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#23682E] transition-colors"
                        >
                          ✓ Confirm Payment
                        </button>
                      )}
                    </div>
                  </td>
                   <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Badge variant={statusColors[isOutForDelivery(order) ? "out_for_delivery" : order.status] ?? "default"}>
                        {(isOutForDelivery(order) ? "out_for_delivery" : order.status).replace(/_/g, " ")}
                      </Badge>
                      {order.returnRequested && !order.returnApproved && (
                        <Badge variant="orange"><RotateCcw className="mr-1 h-3 w-3" /> Return</Badge>
                      )}
                      {order.returnApproved && <Badge variant="fresh">Returned</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {order.deliveryBoyId ? (
                      <div className="text-xs">
                        <p className="text-brand-fresh font-medium"><Truck className="mr-1 inline h-3 w-3" />{boyNameFor(order.deliveryBoyId)}</p>
                        <p className="text-muted">{order.deliveryStatus?.replace(/_/g, " ")}</p>
                      </div>
                    ) : (
                      <div className="text-xs">
                        <span className="text-muted">Unassigned</span>
                        {order.deliveryRejections && order.deliveryRejections.length > 0 && (
                          <p
                            className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-brand-red/10 px-1.5 py-0.5 text-[10px] font-semibold text-brand-red"
                            title={order.deliveryRejections
                              .map((r) => `${r.boyName}: ${r.reason || "no reason given"}`)
                              .join("\n")}
                          >
                            <XCircle className="h-3 w-3" /> Rejected by{" "}
                            {order.deliveryRejections[order.deliveryRejections.length - 1].boyName}
                          </p>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      {order.status === "received" && (
                        <>
                          <button
                            onClick={() => setConfirmOrder(order)}
                            title="Call the customer, then confirm the order"
                            className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors ${
                              confirmedOrders.has(order.id)
                                ? "border-brand-fresh bg-brand-fresh text-white"
                                : "border-border text-muted hover:border-brand-fresh/60 hover:text-foreground"
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" /> {confirmedOrders.has(order.id) ? "Confirmed" : "Confirm"}
                          </button>
                          {confirmedOrders.has(order.id) && (
                            <button
                              onClick={() => togglePacked(order.id)}
                              title={packedOrders.has(order.id) ? "Unmark packed" : "Tick after you have packed it"}
                              className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors ${
                                packedOrders.has(order.id)
                                  ? "border-brand-fresh bg-brand-fresh text-white"
                                  : "border-border text-muted hover:border-brand-fresh/60 hover:text-foreground"
                              }`}
                            >
                              {packedOrders.has(order.id) ? <Check className="h-3.5 w-3.5" /> : <Package className="h-3.5 w-3.5" />} Packed
                            </button>
                          )}
                        </>
                      )}
                      <button onClick={() => setSelectedOrder(order)} className="rounded-lg p-1.5 hover:bg-white/8" title="View details">
                        <Eye className="h-4 w-4 text-muted" />
                      </button>
                      {!isOutForDelivery(order) && order.status !== "delivered" && order.status !== "cancelled" && (
                        <>
                          <Button variant="default" size="sm" onClick={() => setAssignModal(order)}>
                            <Truck className="mr-1 h-3 w-3" /> Assign
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setConfirmCancel(order.id)} className="text-brand-red border-brand-red/30 hover:bg-brand-red/5">
                            <XCircle className="mr-1 h-3 w-3" /> Cancel
                          </Button>
                        </>
                      )}
                      {isOutForDelivery(order) && order.status !== "delivered" && (
                        <>
                          {canReassign(order) && (
                            <Button variant="default" size="sm" onClick={() => setAssignModal(order)}>
                              <RotateCcw className="mr-1 h-3 w-3" /> Reassign
                            </Button>
                          )}
                          <Button variant="default" size="sm" onClick={() => updateStatus(order.id, "delivered")}>
                            <CheckCircle className="mr-1 h-3 w-3" /> Delivered
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setConfirmCancel(order.id)} className="text-brand-red border-brand-red/30 hover:bg-brand-red/5">
                            <XCircle className="mr-1 h-3 w-3" /> Cancel
                          </Button>
                        </>
                      )}
                      {order.status === "delivered" && !order.returnRequested && (
                        <Button variant="outline" size="sm" onClick={() => setReturnModal(order)} className="text-xs">
                          <RotateCcw className="mr-1 h-3 w-3" /> Return
                        </Button>
                      )}
                      {order.status === "delivered" && (
                        <Button variant="outline" size="sm" onClick={() => setConfirmCancel(order.id)} className="text-brand-red border-brand-red/30 hover:bg-brand-red/5">
                          <XCircle className="mr-1 h-3 w-3" /> Cancel
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {visibleCount < filtered.length && (
        <div className="mt-3 flex justify-center">
          <Button variant="outline" onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}>
            Show more ({filtered.length - visibleCount} remaining)
          </Button>
        </div>
      )}

      {/* Cancel confirm modal */}
      {confirmCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setConfirmCancel(null)}>
          <div className="mx-4 w-full max-w-sm rounded-2xl bg-surface p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold">Cancel Order</h3>
            <p className="mt-2 text-sm text-muted">Are you sure you want to cancel order <span className="font-mono font-semibold text-foreground">{confirmCancel}</span>?</p>
            <div className="mt-6 flex gap-3">
              <Button variant="default" onClick={async () => { try { await cancelOrder(confirmCancel); toast.add("Order cancelled", "success"); } catch (e) { toast.add(e instanceof Error ? e.message : "Cancel failed", "error"); } setConfirmCancel(null); }} className="bg-brand-red hover:bg-brand-red/80">
                <XCircle className="mr-1 h-4 w-4" /> Yes, Cancel
              </Button>
              <Button variant="outline" onClick={() => setConfirmCancel(null)}>No</Button>
            </div>
          </div>
        </div>
      )}

      {/* Detail modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="mx-4 w-full max-w-lg rounded-2xl bg-surface p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">{selectedOrder.id}</h3>
              <button onClick={() => setSelectedOrder(null)} className="rounded-lg p-1 hover:bg-white/8"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-muted" />
                <span className="font-medium">{selectedOrder.customerName}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-muted" />
                <span>{selectedOrder.customerPhone}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted">Email:</span>
                <span>{selectedOrder.customerEmail}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted">Payment:</span>
                <span className="font-medium">{paymentMethodLabels[selectedOrder.paymentMethod] || selectedOrder.paymentMethod}</span>
                <Badge variant={paymentBadge[getPaymentStatus(selectedOrder)] ?? "orange"}>
                  {getPaymentStatus(selectedOrder) === "paid" ? "PAID ✓" : "Unpaid"}
                </Badge>
              </div>
              {selectedOrder.upiReference && (
                <div className="flex items-center gap-2">
                  <span className="text-muted">UPI Ref:</span>
                  <span className="font-mono text-xs">{selectedOrder.upiReference}</span>
                </div>
              )}
              {selectedOrder.paymentMethod === "upi" && selectedOrder.paymentStatus === "unpaid" && selectedOrder.upiReference && (
                <button
                  onClick={async () => {
                    try {
                      const res = await fetch("/api/admin/payment", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ order_id: selectedOrder.id }),
                      });
                      if (res.ok) {
                        loadOrders();
                        toast.add("Payment confirmed!", "success");
                        setSelectedOrder(null);
                      } else {
                        toast.add("Failed to confirm payment", "error");
                      }
                    } catch {
                      toast.add("Failed to confirm payment", "error");
                    }
                  }}
                  className="rounded-xl bg-[#2D7D3A] px-4 py-2 text-sm font-bold text-white hover:bg-[#23682E] transition-colors"
                >
                  ✓ Confirm Payment Received
                </button>
              )}
              <div className="flex items-center gap-2">
                <span className="text-muted">Status:</span>
                <Badge variant={statusColors[isOutForDelivery(selectedOrder) ? "out_for_delivery" : selectedOrder.status] ?? "default"}>
                  {(isOutForDelivery(selectedOrder) ? "out_for_delivery" : selectedOrder.status).replace(/_/g, " ")}
                </Badge>
              </div>
              {selectedOrder.deliveryBoyId && (
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-muted" />
                  <span>{boyNameFor(selectedOrder.deliveryBoyId)}</span>
                  <span className="text-xs text-muted">({selectedOrder.deliveryStatus?.replace(/_/g, " ")})</span>
                </div>
              )}
              <div>
                <span className="text-muted flex items-center gap-1 mb-1"><MapPin className="h-3.5 w-3.5" /> Address:</span>
                <div className="rounded-lg bg-surface p-3 text-xs space-y-0.5">
                  <p>{selectedOrder.address.line1}</p>
                  {selectedOrder.address.area && <p>Area: {selectedOrder.address.area}</p>}
                  {selectedOrder.address.landmark && <p>Near: {selectedOrder.address.landmark}</p>}
                  {selectedOrder.address.building && <p>{selectedOrder.address.building}{selectedOrder.address.flat ? `, Flat ${selectedOrder.address.flat}` : ""}{selectedOrder.address.floor ? `, Floor ${selectedOrder.address.floor}` : ""}</p>}
                  <p>{selectedOrder.address.city} — {selectedOrder.address.pincode}</p>
                  {selectedOrder.address.lat && selectedOrder.address.lng && (
                    <a href={`https://www.google.com/maps/dir/?api=1&destination=${selectedOrder.address.lat},${selectedOrder.address.lng}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-brand-blue underline">
                      <MapPin className="h-3 w-3" /> Open in Maps
                    </a>
                  )}
                  {(!selectedOrder.address.lat || !selectedOrder.address.lng) && (
                    <p className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-600">
                      <AlertTriangle className="h-3 w-3" /> No GPS — confirm delivery area by phone
                    </p>
                  )}
                </div>
              </div>
              <div>
                <span className="text-muted flex items-center gap-1 mb-1"><Package className="h-3.5 w-3.5" /> Products:</span>
                <ul className="space-y-1.5">
                  {selectedOrder.items.map((item, i) => {
                    const prod = productMap.get(item.product.id) as Product | undefined;
                    return (
                      <li key={i} className="flex gap-2.5 rounded-lg bg-white/5 px-3 py-2.5 text-xs">
                        {item.product.image ? (
                          <img src={item.product.image} alt="" loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface"><ImageIcon className="h-4 w-4 text-muted" /></div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground truncate">{item.product.name}</span>
                            <span className="shrink-0 font-semibold">{item.quantity} × {formatPrice(getItemUnitPrice(item))}</span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
                            {item.selectedWeight && (
                              <span className="rounded bg-brand-fresh/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-fresh">{item.selectedWeight}</span>
                            )}
                            {item.selectedCut && (
                              <span className="rounded bg-brand-blue/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-blue">{item.selectedCut}</span>
                            )}
                            {item.selectedCleaning && (
                              <span className="rounded bg-brand-purple/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-purple">{item.selectedCleaning}</span>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="flex justify-between border-t pt-2 text-sm font-bold">
                <span>Total</span>
                <span className="text-foreground">{formatPrice(selectedOrder.total)}</span>
              </div>
            </div>
            <div className="mt-6 flex gap-3">
              {!isOutForDelivery(selectedOrder) && selectedOrder.status !== "delivered" && selectedOrder.status !== "cancelled" && (
                <>
                  <Button variant="default" onClick={() => { setAssignModal(selectedOrder); setSelectedOrder(null); }}>
                    <Truck className="mr-1 h-3 w-3" /> Assign Delivery
                  </Button>
                  <Button variant="outline" onClick={() => { setConfirmCancel(selectedOrder.id); setSelectedOrder(null); }} className="text-brand-red border-brand-red/30">
                    <XCircle className="mr-1 h-3 w-3" /> Cancel Order
                  </Button>
                </>
              )}
              {isOutForDelivery(selectedOrder) && selectedOrder.status !== "delivered" && (
                <>
                  {canReassign(selectedOrder) && (
                    <Button variant="default" onClick={() => { setAssignModal(selectedOrder); setSelectedOrder(null); }}>
                      <RotateCcw className="mr-1 h-3 w-3" /> Reassign Delivery
                    </Button>
                  )}
                  <Button variant="default" onClick={() => { updateStatus(selectedOrder.id, "delivered"); setSelectedOrder(null); }}>
                    <CheckCircle className="mr-1 h-3 w-3" /> Mark Delivered
                  </Button>
                  <Button variant="outline" onClick={() => { setConfirmCancel(selectedOrder.id); setSelectedOrder(null); }} className="text-brand-red border-brand-red/30">
                    <XCircle className="mr-1 h-3 w-3" /> Cancel Order
                  </Button>
                </>
              )}
              <Button variant="outline" onClick={() => setSelectedOrder(null)}>Close</Button>
              {selectedOrder.status === "delivered" && (
                <Button variant="outline" onClick={() => { setConfirmCancel(selectedOrder.id); setSelectedOrder(null); }} className="text-brand-red border-brand-red/30">
                  <XCircle className="mr-1 h-3 w-3" /> Cancel Order
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {assignModal && (
        <AssignModal
          order={assignModal}
          onAssign={async (boyId, boyName, boyEmail) => {
            const result = await assignDeliveryBoy(assignModal.id, boyId, boyName, boyEmail);
            if (result?.assignment) {
              const store = useDeliveryStore.getState();
              store.setAssignments([...store.assignments, result.assignment]);
            }
            setAssignModal(null);
          }}
          onClose={() => setAssignModal(null)}
        />
      )}

      {returnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setReturnModal(null)}>
          <div className="mx-4 max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-surface p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Return Request</h3>
              <button onClick={() => setReturnModal(null)} className="rounded-lg p-1 hover:bg-white/8"><X className="h-5 w-5" /></button>
            </div>
            <p className="mt-3 text-sm text-muted">Customer <span className="font-semibold text-foreground">{returnModal.customerName}</span> has requested a return for order {returnModal.id}.</p>
            <div className="mt-4 rounded-xl bg-surface p-3 text-sm">
              <p className="font-medium">{returnModal.customerName}</p>
              <p className="mt-1 text-muted">{returnModal.customerPhone}</p>
              <p className="text-muted">{returnModal.address.line1}</p>
              {returnModal.address.area && <p className="text-muted">Area: {returnModal.address.area}</p>}
              {returnModal.address.landmark && <p className="text-muted">Near: {returnModal.address.landmark}</p>}
              {returnModal.address.building && <p className="text-muted">{returnModal.address.building}{returnModal.address.flat ? `, Flat ${returnModal.address.flat}` : ""}{returnModal.address.floor ? `, Floor ${returnModal.address.floor}` : ""}</p>}
              <p className="text-muted">{returnModal.address.city} — {returnModal.address.pincode}</p>
            </div>
            <div className="mt-4 flex gap-3">
              <Button variant="default" onClick={() => { approveReturn(returnModal.id); setReturnModal(null); }}>Approve Return</Button>
              <Button variant="outline" onClick={() => setReturnModal(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {showManualOrder && (
        <ManualOrderModal
          products={allProducts ?? []}
          onSaved={() => loadOrders()}
          onClose={() => setShowManualOrder(false)}
        />
      )}

      {confirmOrder && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setConfirmOrder(null)}>
          <div className="mx-4 w-full max-w-sm rounded-2xl bg-surface p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Order Confirmation</h3>
              <button onClick={() => setConfirmOrder(null)} className="rounded-lg p-1 hover:bg-white/8"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-3 rounded-xl bg-white/5 p-3">
              <p className="font-mono text-xs font-semibold text-brand-fresh">{confirmOrder.id}</p>
              <p className="mt-1 text-sm font-medium">{confirmOrder.customerName}</p>
              <p className="text-xs text-muted">{confirmOrder.customerPhone} · {confirmOrder.address.area || confirmOrder.address.line1}</p>
            </div>

            <button
              onClick={() => toggleConfirmed(confirmOrder.id)}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                confirmedOrders.has(confirmOrder.id)
                  ? "border-brand-fresh bg-brand-fresh/10 text-brand-fresh"
                  : "border-border hover:bg-white/5"
              }`}
            >
              <CheckCircle className={`h-4 w-4 ${confirmedOrders.has(confirmOrder.id) ? "text-brand-fresh" : "text-muted"}`} />
              {confirmedOrders.has(confirmOrder.id) ? "Confirmed on call ✓" : "Tap when call done & confirmed"}
            </button>

            {confirmedOrders.has(confirmOrder.id) && (
              <button
                onClick={() => togglePacked(confirmOrder.id)}
                className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                  packedOrders.has(confirmOrder.id)
                    ? "border-brand-fresh bg-brand-fresh/10 text-brand-fresh"
                    : "border-border hover:bg-white/5"
                }`}
              >
                {packedOrders.has(confirmOrder.id) ? <CheckCircle className="h-4 w-4 text-brand-fresh" /> : <Package className={`h-4 w-4 ${packedOrders.has(confirmOrder.id) ? "text-brand-fresh" : "text-muted"}`} />}
                {packedOrders.has(confirmOrder.id) ? "Packed & ready ✓" : "Tick after you have packed it"}
              </button>
            )}

            <div className="mt-3 space-y-2">
              <a
                href={telHref(confirmOrder.customerPhone)}
                onClick={() => setConfirmOrder(null)}
                className="flex items-center gap-2.5 rounded-xl border border-border px-4 py-3 text-sm font-semibold hover:bg-white/5"
              >
                <Phone className="h-4 w-4 text-brand-blue" /> Call {confirmOrder.customerPhone}
              </a>
              <button
                onClick={() => toggleRegular(confirmOrder.customerPhone)}
                className={`flex w-full items-center gap-2.5 rounded-xl border border-border px-4 py-3 text-sm font-semibold hover:bg-white/5 ${regulars.has(normalizePhone(confirmOrder.customerPhone)) ? "text-amber-500" : ""}`}
              >
                <Star className={`h-4 w-4 ${regulars.has(normalizePhone(confirmOrder.customerPhone)) ? "fill-amber-400 text-amber-400" : "text-muted"}`} />
                {regulars.has(normalizePhone(confirmOrder.customerPhone)) ? "Regular customer — remove" : "Regular customer"}
              </button>
              <button
                onClick={() => { setConfirmOrder(null); setConfirmCancel(confirmOrder.id); }}
                className="flex w-full items-center gap-2.5 rounded-xl border border-brand-red/30 px-4 py-3 text-sm font-semibold text-brand-red hover:bg-brand-red/5"
              >
                <XCircle className="h-4 w-4" /> Cancel order
              </button>
            </div>

            <button onClick={() => setConfirmOrder(null)} className="mt-3 w-full rounded-full border border-border py-2.5 text-sm font-semibold text-muted hover:bg-white/5">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AssignModal({ order, onAssign, onClose }: {
  order: { id: string; deliveryBoyId?: string | null };
  onAssign: (boyId: string, boyName: string, boyEmail?: string) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(order.deliveryBoyId ?? null);
    const deliveryBoys = useDeliveryStore((s) => s.deliveryBoys);
    const boys = deliveryBoys.map((b) => ({ id: b.id, name: b.name, phone: b.phone ?? "", area: b.area || "", isActive: true, email: b.email }));

  useEffect(() => {
    useDeliveryStore.getState().loadBoys();
  }, []);

  const allBoys = boys.filter((b) => b.isActive !== false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="mx-4 max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-2xl bg-surface p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{order.deliveryBoyId ? "Reassign Delivery" : "Assign Delivery"}</h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-white/8"><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-2 text-sm text-muted">Order: {order.id}</p>
        {order.deliveryBoyId && (
          <p className="mt-1 text-[11px] text-muted">The partner has not accepted yet — you can reassign to someone else.</p>
        )}
        {allBoys.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No delivery boys available. Add one in Delivery Boys section.</p>
        ) : (
          <div className="mt-4 max-h-[55vh] space-y-2 overflow-y-auto pr-1">
            {allBoys.map((boy) => (
              <button key={boy.id} onClick={() => setSelected(boy.id)}
                className={`w-full rounded-xl border p-3 text-left text-sm transition-all ${selected === boy.id ? "border-brand-dark bg-brand-dark/5" : "border-border hover:border-gray-300"}`}>
                <p className="font-medium">{boy.name}</p>
                <p className="text-muted">{boy.phone} · {boy.area}</p>
              </button>
            ))}
          </div>
        )}
        <div className="mt-6 flex gap-3">
          <Button variant="default" disabled={!selected}
            onClick={() => { const boy = allBoys.find((b) => b.id === selected); if (boy) onAssign(boy.id, boy.name, boy.email); }}>
            {order.deliveryBoyId ? "Reassign" : "Assign"}
          </Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </div>
  );
}
