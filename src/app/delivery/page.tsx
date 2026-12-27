"use client";

import { useDeliveryStore } from "@/store/delivery-store";
import { useOrderStore } from "@/store/order-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatPrice, getItemUnitPrice } from "@/lib/utils";
import { calcDistance, formatDistance, HUB_COORDS } from "@/lib/geo";
import { isPageVisible } from "@/lib/page-visible";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import LiveMap from "@/components/maps/LiveMap";
import { useToast } from "@/components/ui/toaster";
import type { DeliveryAssignment, AvailableOrder } from "@/types";
import {
  Navigation, MapPin, Phone, Package, CheckCircle, Truck, ShoppingBag, Radio, Loader2, LocateFixed,
  ImageIcon, ClipboardList, Wallet, Banknote, QrCode, X, IndianRupee, XCircle, Route, ChevronDown,
  Inbox, RefreshCw, Clock, Eye,
} from "lucide-react";

// UPI QR shown to the customer so they can scan & pay at the door.
const SHOP_UPI_QR =
  "https://res.cloudinary.com/uwn6uqmj/image/upload/v1789301757/WhatsApp_Image_2026-09-13_at_12.14.05_PM.jpg";

// ── Helpers ──────────────────────────────────────────

const statusLabels: Record<string, string> = {
  assigned: "Assigned",
  accepted: "Accepted",
  picked_up: "Picked Up",
  delivered: "Delivered",
};

const statusColors: Record<string, "blue" | "orange" | "fresh" | "default"> = {
  assigned: "blue",
  accepted: "orange",
  picked_up: "fresh",
  delivered: "fresh",
};

/** One Google Maps trip for the whole run (Google accepts up to 9 waypoints). */
function buildMapsRoute(
  stops: { pos: [number, number] }[],
  origin: [number, number]
): string {
  if (stops.length === 0) return "#";
  const dest = stops[stops.length - 1].pos;
  const waypoints = stops
    .slice(0, -1)
    .map((s) => `${s.pos[0]},${s.pos[1]}`)
    .slice(0, 9)
    .join("|");
  const params = new URLSearchParams({
    api: "1",
    origin: `${origin[0]},${origin[1]}`,
    destination: `${dest[0]},${dest[1]}`,
    travelmode: "driving",
  });
  if (waypoints) params.set("waypoints", waypoints);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function EarningsCard() {
  const [earnings, setEarnings] = useState<{ total: number; weekTotal: number; deliveries: number; weekDeliveries: number; todayCollected?: number; cashToday?: number; upiToday?: number } | null>(null);

  useEffect(() => {
    fetch("/api/delivery/earnings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setEarnings(d))
      .catch(() => {});
  }, []);

  if (!earnings) return null;

  return (
    <div className="rounded-2xl border border-brand-fresh/20 bg-gradient-to-br from-brand-fresh/10 to-transparent p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-fresh/15">
            <Wallet className="h-5 w-5 text-brand-fresh" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Total Earnings</p>
            <p className="text-2xl font-extrabold text-foreground">{formatPrice(earnings.total)}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">This Week</p>
          <p className="text-lg font-bold text-brand-fresh">{formatPrice(earnings.weekTotal)}</p>
          <p className="text-xs text-muted mt-0.5">{earnings.weekDeliveries} deliveries</p>
        </div>
      </div>
      {typeof earnings.todayCollected === "number" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Today&apos;s Collection</p>
            <p className="text-base font-extrabold tabular-nums text-foreground">{formatPrice(earnings.todayCollected)}</p>
            <p className="mt-0.5 text-[10px] text-muted">Collected for the shop (incl. delivery fee) — separate from your pay</p>
          </div>
          <div className="text-right text-xs tabular-nums text-muted">
            <p>💰 Cash {formatPrice(earnings.cashToday ?? 0)}</p>
            <p className="mt-0.5">📲 UPI {formatPrice(earnings.upiToday ?? 0)}</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Delivery Card ────────────────────────────────────

function DeliveryCard({
  a, currentPosition, customerLocations,
  onAccept, onPickUp, onComplete, onReject, onViewItems,
}: {
  a: DeliveryAssignment;
  currentPosition: [number, number] | null;
  customerLocations: Record<string, [number, number]>;
  onAccept: (orderId: string) => void;
  onPickUp: (orderId: string) => void;
  onComplete: (a: DeliveryAssignment, mode: "cash" | "upi") => void;
  onReject: (a: DeliveryAssignment) => void;
  onViewItems: (a: DeliveryAssignment) => void;
}) {
return (
    <div className="mb-3 rounded-2xl border border-white/5 bg-surface p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate font-bold text-foreground">{a.customerName}</p>
            <Badge variant={statusColors[a.status] ?? "blue"}>
              {statusLabels[a.status] ?? a.status}
            </Badge>
            {a.paymentStatus === "paid" ? (
              <Badge variant="fresh">Paid</Badge>
            ) : (
              <Badge variant="orange">COD</Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted">{a.customerPhone}</p>
          <p className="mt-0.5 truncate text-[10px] font-mono text-muted">Order: {a.orderId}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => onViewItems(a)}
            aria-label="View items"
            title="View items"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-brand-blue transition-colors hover:bg-brand-blue/10"
          >
            <Eye className="h-4 w-4" />
          </button>
          <p className="text-sm font-extrabold tabular-nums">{formatPrice(a.total)}</p>
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-white/5 p-3 text-sm">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <div>
            <p className="font-medium text-foreground">{a.address.line1}</p>
            {a.address.area && <p className="text-muted">Area: {a.address.area}</p>}
            {a.address.landmark && <p className="text-muted">Landmark: {a.address.landmark}</p>}
            {a.address.building && (
              <p className="text-muted">
                {a.address.building}
                {a.address.flat ? `, Flat ${a.address.flat}` : ""}
                {a.address.floor ? `, Floor ${a.address.floor}` : ""}
              </p>
            )}
            {a.address.line2 && <p className="text-muted">{a.address.line2}</p>}
            <p className="text-muted">{a.address.city} — {a.address.pincode}</p>
          </div>
        </div>
        {a.address.lat && a.address.lng && (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${a.address.lat},${a.address.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-blue/10 px-3 py-1.5 text-xs font-medium text-brand-blue hover:bg-brand-blue/20"
          >
            <Navigation className="h-3.5 w-3.5" /> Navigate
          </a>
        )}
        {currentPosition && customerLocations[a.orderId] && (
          <div className="mt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold text-muted uppercase tracking-wide">Live Tracking</span>
              <span className="text-[10px] font-mono text-brand-fresh">
                {(() => {
                  const [blat, blng] = currentPosition;
                  const [clat, clng] = customerLocations[a.orderId];
                  return `${formatDistance(calcDistance(blat, blng, clat, clng))} away`;
                })()}
              </span>
            </div>
            <LiveMap
              center={currentPosition}
              zoom={15}
              markers={[
                { position: currentPosition, icon: "boy", label: "You" },
                { position: customerLocations[a.orderId], icon: "customer", label: a.customerName },
              ]}
              className="h-40 w-full rounded-xl"
            />
          </div>
        )}
      </div>

      {(() => {
        const totalQty = a.items.reduce((n, i) => n + (i.quantity || 1), 0);
        return (
          <div className="mt-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <ShoppingBag className="h-3.5 w-3.5" /> {totalQty} item{totalQty === 1 ? "" : "s"}
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {a.items.map((item, i) => (
                <li key={i} className="flex gap-2.5 rounded-xl bg-white/5 p-2.5 text-xs">
                  {item.product.image ? (
                    <img src={item.product.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface"><ImageIcon className="h-4 w-4 text-muted" /></div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 break-words font-semibold leading-snug text-foreground">{item.product.name}</span>
                      <span className="shrink-0 text-right font-bold text-foreground">{item.quantity} × {formatPrice(getItemUnitPrice(item))}</span>
                    </div>
                    {(item.selectedWeight || item.selectedCut || item.selectedCleaning) && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {item.selectedWeight && <span className="rounded bg-brand-fresh/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-fresh">{item.selectedWeight}</span>}
                        {item.selectedCut && <span className="rounded bg-brand-blue/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-blue">{item.selectedCut}</span>}
                        {item.selectedCleaning && <span className="rounded bg-brand-purple/10 px-1.5 py-0.5 text-[10px] font-medium text-[#7C3AED]">{item.selectedCleaning}</span>}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })()}

      <div className="mt-4 flex flex-col gap-3 border-t border-white/5 pt-3 sm:flex-row sm:items-center sm:gap-3">
        <a
          href={`tel:${a.customerPhone}`}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-muted hover:bg-white/5 sm:w-auto"
        >
          <Phone className="h-3.5 w-3.5" /> Call
        </a>

        <div className="flex flex-col items-stretch gap-2 sm:ml-auto sm:items-end">
          {a.status === "assigned" && (
            <div className="flex w-full items-center justify-center gap-2 sm:w-auto sm:justify-end">
              <Button variant="outline" size="sm" onClick={() => onReject(a)}>
                <XCircle className="mr-1 h-4 w-4" /> Reject
              </Button>
              <Button variant="default" size="sm" onClick={() => onAccept(a.orderId)}>
                <CheckCircle className="mr-1 h-4 w-4" /> Accept
              </Button>
            </div>
          )}
          {a.status === "accepted" && (
            <>
              <Button variant="default" size="sm" onClick={() => onPickUp(a.orderId)}>
                <Truck className="mr-1 h-4 w-4" /> Mark Picked Up
              </Button>
              <button
                onClick={() => onReject(a)}
                className="inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-brand-red hover:text-red-400"
              >
                <XCircle className="h-3.5 w-3.5" /> Reject order
              </button>
            </>
          )}
          {a.status === "picked_up" && (
            a.paymentStatus === "paid" ? (
              <Button variant="fresh" size="sm" onClick={() => onComplete(a, "upi")}>
                <CheckCircle className="mr-1 h-4 w-4" /> Confirm Delivered
              </Button>
            ) : (
              <div className="flex w-full flex-col gap-2 rounded-xl border border-dashed border-brand-fresh/30 bg-brand-fresh/5 p-3">
                <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Collect payment from customer
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onComplete(a, "cash")}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-brand-fresh/30 bg-brand-fresh/10 px-3 py-2.5 text-xs font-bold text-brand-fresh transition-colors hover:bg-brand-fresh/20"
                  >
                    <Banknote className="h-4 w-4" /> Cash Collected
                  </button>
                  <button
                    onClick={() => onComplete(a, "upi")}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-brand-blue/30 bg-brand-blue/10 px-3 py-2.5 text-xs font-bold text-brand-blue transition-colors hover:bg-brand-blue/20"
                  >
                    <QrCode className="h-4 w-4" /> UPI / Online
                  </button>
                </div>
                <p className="text-center text-[10px] text-muted">
                  Picked up already? Complete the delivery or call the shop for help.
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

// ── Items Modal (eye button) ─────────────────────────

type ItemView = {
  name: string;
  image?: string;
  quantity: number;
  weight?: string;
  cut?: string;
  cleaning?: string;
  unitPrice?: number;
};

function ItemsModal({
  title, subtitle, items, onClose,
}: {
  title: string;
  subtitle?: string;
  items: ItemView[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[1230] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-surface p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-blue/15">
              <ShoppingBag className="h-5 w-5 text-brand-blue" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">{title}</p>
              {subtitle && <p className="text-[11px] text-muted">{subtitle}</p>}
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted transition-colors hover:bg-white/5 hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-4 space-y-2">
          {items.map((it, i) => (
            <li key={i} className="flex gap-3 rounded-xl border border-border bg-surface p-3">
              {it.image ? (
                <img src={it.image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-surface-2">
                  <ImageIcon className="h-5 w-5 text-muted" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words text-sm font-semibold leading-snug text-foreground">{it.name}</span>
                  {typeof it.unitPrice === "number" && it.unitPrice > 0 && (
                    <span className="shrink-0 text-sm font-bold text-foreground">{it.quantity} × {formatPrice(it.unitPrice)}</span>
                  )}
                </div>
                {(it.weight || it.cut || it.cleaning) && (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {it.weight && <span className="rounded bg-brand-fresh/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-fresh">{it.weight}</span>}
                    {it.cut && <span className="rounded bg-brand-blue/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-blue">{it.cut}</span>}
                    {it.cleaning && <span className="rounded bg-brand-purple/10 px-1.5 py-0.5 text-[10px] font-medium text-[#7C3AED]">{it.cleaning}</span>}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>

        <Button variant="outline" className="mt-4 w-full" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}

// ── Payment Collection Modal ─────────────────────────

function DeliveryPaymentModal({
  a, mode, amount, setAmount, submitting, onClose, onConfirm,
}: {
  a: DeliveryAssignment;
  mode: "cash" | "upi";
  amount: string;
  setAmount: (v: string) => void;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const numeric = Number(amount);
  const invalid = !Number.isFinite(numeric) || numeric <= 0 || numeric > a.total;

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-surface p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${mode === "cash" ? "bg-brand-fresh/15" : "bg-brand-blue/15"}`}>
              {mode === "cash" ? (
                <Banknote className={`h-5 w-5 ${mode === "cash" ? "text-brand-fresh" : "text-brand-blue"}`} />
              ) : (
                <QrCode className="h-5 w-5 text-brand-blue" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">{mode === "cash" ? "Cash Collection" : "UPI / Online Payment"}</p>
              <p className="text-[11px] text-muted">{a.orderId}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted transition-colors hover:bg-white/5 hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === "upi" && (
          <div className="mt-4 rounded-2xl border border-border bg-white p-3 sm:p-4">
            <img src={SHOP_UPI_QR} alt="UPI QR code" className="mx-auto h-48 w-48 object-contain sm:h-60 sm:w-60" />
            <p className="mt-2 text-center text-[11px] text-muted">Ask the customer to scan this QR and pay</p>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between rounded-xl bg-white/5 px-4 py-3">
          <span className="text-xs font-medium text-muted">Order Total</span>
          <span className="text-base font-extrabold text-foreground">{formatPrice(a.total)}</span>
        </div>

        <div className="mt-3">
          <label className="text-xs font-medium text-muted">
            {mode === "cash" ? "Cash received" : "Amount paid via UPI"}
          </label>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3">
            <IndianRupee className="h-4 w-4 text-muted" />
            <input
              type="number"
              inputMode="decimal"
              min={1}
              max={a.total}
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full bg-transparent text-lg font-bold text-foreground outline-none placeholder:text-muted/50"
              autoFocus
            />
          </div>
          {amount && invalid && (
            <p className="mt-1 text-[10px] text-brand-red">Enter an amount between ₹1 and {formatPrice(a.total)}</p>
          )}
        </div>

        <button
          onClick={onConfirm}
          disabled={invalid || submitting}
          className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold shadow-md transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${
            mode === "cash"
              ? "bg-[#2D7D3A] text-white shadow-black/20 hover:bg-[#23682E]"
              : "bg-[#4FA8D8] text-white shadow-black/20 hover:bg-[#3D96C6]"
          }`}
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
          {mode === "cash" ? "Confirm Cash Collected" : "Payment Received — Complete Delivery"}
        </button>
      </div>
    </div>
  );
}

// ── Main Dashboard ───────────────────────────────────

const STALE_MS = 48 * 60 * 60 * 1000;

export default function DeliveryDashboard() {
  const { boy, assignments } = useDeliveryStore();
  const { acceptDelivery, pickUpDelivery, completeDelivery } = useOrderStore();
  const toast = useToast();

  const [tracking, setTracking] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const watchIdRef = useRef<number | null>(null);
  const [loadingAssignments, setLoadingAssignments] = useState(true);
  const [currentPosition, setCurrentPosition] = useState<[number, number] | null>(null);
  const [customerLocations, setCustomerLocations] = useState<Record<string, [number, number]>>({});
  const [payModal, setPayModal] = useState<{ a: DeliveryAssignment; mode: "cash" | "upi" } | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [rejectFor, setRejectFor] = useState<DeliveryAssignment | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectNote, setRejectNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [available, setAvailable] = useState<AvailableOrder[]>([]);
  const [availableLoading, setAvailableLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [previewOrder, setPreviewOrder] = useState<AvailableOrder | null>(null);
  const [itemsModal, setItemsModal] = useState<{ title: string; subtitle?: string; items: ItemView[] } | null>(null);
  const [showRoute, setShowRoute] = useState(true);
  const positionRef = useRef<[number, number] | null>(null);

  const active = useMemo(() => {
    const now = Date.now();
    return assignments.filter((a) => {
      if (a.deliveryBoyId !== boy?.id || a.status === "delivered" || a.status === "cancelled") return false;
      const ts = new Date(a.assignedAt).getTime();
      const age = Number.isFinite(ts) ? now - ts : 0;
      return age < STALE_MS;
    });
  }, [assignments, boy?.id]);
  const activeOrderIds = useMemo(() => active.map((a) => a.orderId), [active]);

  // Keep the latest GPS fix in a ref so the 30s pool refresh can use it without
  // resetting the interval on every position update.
  useEffect(() => {
    positionRef.current = currentPosition;
  }, [currentPosition]);

  const loadAvailable = useCallback(async () => {
    if (!boy) return;
    try {
      const pos = positionRef.current;
      const qs = pos ? `?lat=${pos[0]}&lng=${pos[1]}` : "";
      const res = await fetch(`/api/delivery/available${qs}`);
      if (!res.ok) return;
      const json = await res.json();
      setAvailable(Array.isArray(json.available) ? json.available : []);
    } catch {
      // keep the previous list on a network blip
    } finally {
      setAvailableLoading(false);
    }
  }, [boy]);

  useEffect(() => {
    if (!boy) return;
    loadAvailable();
    const interval = setInterval(() => {
      if (isPageVisible()) loadAvailable();
    }, 30000);
    return () => clearInterval(interval);
  }, [boy, loadAvailable]);

  // Refresh once when the first GPS fix arrives so distances populate without
  // waiting for the next 30s tick.
  const hadPositionRef = useRef(false);
  useEffect(() => {
    if (currentPosition && !hadPositionRef.current) {
      hadPositionRef.current = true;
      loadAvailable();
    }
  }, [currentPosition, loadAvailable]);

  // ── My route: nearest-stop-first ordering of THIS boy's assignments ──
  const AVG_SPEED_KMPH = 20;
  const routeOrigin = currentPosition ?? HUB_COORDS;

  const routeStops = useMemo(() => {
    const remaining = active
      .map((a) => {
        const lat = a.address.lat;
        const lng = a.address.lng;
        if (typeof lat !== "number" || typeof lng !== "number") return null;
        return { a, pos: [lat, lng] as [number, number] };
      })
      .filter((s): s is { a: DeliveryAssignment; pos: [number, number] } => s !== null);
    if (remaining.length === 0) return [] as { a: DeliveryAssignment; pos: [number, number] }[];

    const ordered: { a: DeliveryAssignment; pos: [number, number] }[] = [];
    let cur: [number, number] = routeOrigin;
    while (remaining.length > 0) {
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const d = calcDistance(cur[0], cur[1], remaining[i].pos[0], remaining[i].pos[1]);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      const [next] = remaining.splice(bestIdx, 1);
      ordered.push(next);
      cur = next.pos;
    }
    return ordered;
  }, [active, routeOrigin]);

  const routeStats = useMemo(() => {
    if (routeStops.length === 0) return null;
    const points: [number, number][] = [routeOrigin];
    for (const s of routeStops) points.push(s.pos);
    const legs: number[] = [];
    let totalKm = 0;
    for (let i = 1; i < points.length; i++) {
      const d = calcDistance(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
      legs.push(d);
      totalKm += d;
    }
    const minutes = Math.max(3, Math.round((totalKm / AVG_SPEED_KMPH) * 60));
    return { totalKm, legs, minutes };
  }, [routeStops, routeOrigin]);

  const routeMarkers = useMemo(() => {
    const markers: { position: [number, number]; icon: "boy" | "store" | "order" | "active"; label?: string }[] = [
      { position: HUB_COORDS, icon: "store", label: "Hub — MCQF+GFQ, Siliguri" },
    ];
    if (currentPosition) markers.push({ position: currentPosition, icon: "boy", label: "You (live GPS)" });
    routeStops.forEach((s, i) => {
      markers.push({ position: s.pos, icon: "active", label: `Accepted stop ${i + 1} — ${s.a.orderId}` });
    });
    // Open (unaccepted) orders are shown as grey pins so the partner can see
    // everything on one map before deciding what to take.
    available.forEach((o) => {
      if (o.lat != null && o.lng != null) {
        markers.push({
          position: [o.lat, o.lng],
          icon: "order",
          label: `Open order — ${o.customerName}${o.area ? `, ${o.area}` : ""}${o.distanceKm !== null ? ` (${o.distanceKm} km)` : ""} · #${o.id.slice(-4)}`,
        });
      }
    });
    return markers;
  }, [currentPosition, routeStops, available]);

  const routePolyline = useMemo(() => {
    if (routeStops.length === 0) return [];
    const points: [number, number][] = [routeOrigin];
    for (const s of routeStops) points.push(s.pos);
    return [{ points, color: "#FF7A00" }];
  }, [routeStops, routeOrigin]);

  // ── Load assigned deliveries + poll for new assignments ──
  useEffect(() => {
    const load = async () => {
      if (useDeliveryStore.getState().boy) {
        await useDeliveryStore.getState().loadAssignments();
      }
      setLoadingAssignments(false);
    };
    load();
    const interval = setInterval(() => {
      if (isPageVisible() && useDeliveryStore.getState().boy) {
        useDeliveryStore.getState().loadAssignments();
      }
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  // ── Share GPS while there are active deliveries ──
  const sendLocation = useCallback(async (lat: number, lng: number) => {
    // Always update the local fix (used for pool distances and the route
    // planner); only push it to orders that are actively being delivered.
    setCurrentPosition([lat, lng]);
    if (!boy || activeOrderIds.length === 0) return;
    for (const orderId of activeOrderIds) {
      try {
        await fetch("/api/delivery/location", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deliveryBoyId: boy.id, orderId, lat, lng }),
        });
      } catch {}
    }
  }, [boy, activeOrderIds]);

  useEffect(() => {
    // Track GPS even without active deliveries so the open-order pool can be
    // sorted by distance. Location is only sent to the server when there is an
    // active order (sendLocation guards on activeOrderIds).
    if (!boy) return;

    if (!navigator.geolocation) {
      setGpsError("GPS not supported");
      return;
    }

    setGpsError("");

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setTracking(true);
        setGpsError("");
        sendLocation(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setTracking(false);
        setGpsError(err.message);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [boy, activeOrderIds.join(","), sendLocation]);

  useEffect(() => {
    const locs: Record<string, [number, number]> = {};
    for (const a of active) {
      if (a.address.lat && a.address.lng) {
        locs[a.orderId] = [a.address.lat, a.address.lng];
      }
    }
    setCustomerLocations(locs);
  }, [active]);

  const handleAcceptDelivery = (orderId: string) => {
    acceptDelivery(orderId);
    useDeliveryStore.getState().setAssignments(
      useDeliveryStore.getState().assignments.map((x) =>
        x.orderId === orderId ? { ...x, status: "accepted" as const } : x
      )
    );
  };

  const handlePickUp = (orderId: string) => {
    pickUpDelivery(orderId);
    useDeliveryStore.getState().setAssignments(
      useDeliveryStore.getState().assignments.map((x) =>
        x.orderId === orderId ? { ...x, status: "picked_up" as const } : x
      )
    );
  };

  const markAssignmentDelivered = (
    orderId: string,
    paymentStatus: "paid" | "unpaid" | "refunded" | undefined,
    collected?: { method: "cash" | "upi"; amount: number }
  ) => {
    const deliveredAt = new Date().toISOString();
    useDeliveryStore.getState().setAssignments(
      useDeliveryStore.getState().assignments.map((x) =>
        x.orderId === orderId
          ? {
              ...x,
              status: "delivered" as const,
              deliveredAt,
              paymentStatus: paymentStatus || x.paymentStatus,
              ...(collected
                ? {
                    collectedAmount: collected.amount,
                    collectedMethod: collected.method,
                    collectedAt: deliveredAt,
                  }
                : {}),
            }
          : x
      )
    );
  };

  const handleComplete = (a: DeliveryAssignment, mode: "cash" | "upi") => {
    if (a.paymentStatus === "paid") {
      setSubmitting(true);
      completeDelivery(a.orderId, "upi", a.total, "prepaid")
        .then(() => {
          markAssignmentDelivered(a.orderId, "paid");
          toast.add("Delivery marked as delivered");
        })
        .catch((e) => toast.add((e instanceof Error ? e.message : "Something went wrong") + " — try again"))
        .finally(() => setSubmitting(false));
      return;
    }
    setPayAmount(String(a.total));
    setPayModal({ a, mode });
  };

  const handleModalConfirm = async () => {
    if (!payModal) return;
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > payModal.a.total) return;
    const { a, mode } = payModal;
    setSubmitting(true);
    try {
      await completeDelivery(a.orderId, mode, Math.round(amount * 100) / 100);
      markAssignmentDelivered(a.orderId, "paid", { method: mode, amount });
      toast.add(mode === "cash" ? `Cash ${formatPrice(amount)} collected — delivery completed` : `${formatPrice(amount)} received — delivery completed`);
      setPayModal(null);
    } catch (e) {
      toast.add((e instanceof Error ? e.message : "Something went wrong") + " — try again");
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaim = async (orderId: string) => {
    if (claimingId) return;
    setClaimingId(orderId);
    try {
      const res = await fetch("/api/delivery/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json().catch(() => ({} as Record<string, unknown>));
      if (!res.ok) {
        toast.add(String(json.error ?? "Could not accept this order"), "error");
        // Someone else won the race — remove it from the pool immediately.
        setAvailable((prev) => prev.filter((o) => o.id !== orderId));
        return;
      }
      setAvailable((prev) => prev.filter((o) => o.id !== orderId));
      toast.add("Order accepted — it's now in My Deliveries");
      await useDeliveryStore.getState().loadAssignments();
    } catch {
      toast.add("Network error — try again", "error");
    } finally {
      setClaimingId(null);
      setPreviewOrder((p) => (p && p.id === orderId ? null : p));
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectFor || rejecting) return;
    setRejecting(true);
    const assignment = rejectFor;
    try {
      const reason = [rejectReason, rejectNote.trim()].filter(Boolean).join(" — ");
      const res = await fetch("/api/delivery/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: assignment.orderId, reason }),
      });
      const json = await res.json().catch(() => ({} as Record<string, unknown>));
      if (!res.ok) {
        toast.add(String(json.error ?? "Could not reject this order"), "error");
        return;
      }
      useDeliveryStore.getState().setAssignments(
        useDeliveryStore.getState().assignments.filter((x) => x.orderId !== assignment.orderId)
      );
      setRejectFor(null);
      setRejectReason("");
      setRejectNote("");
      toast.add("Order returned to the pool — the shop can assign another partner");
      loadAvailable();
    } catch {
      toast.add("Network error — try again", "error");
    } finally {
      setRejecting(false);
    }
  };

  const openAssignmentItems = (a: DeliveryAssignment) => {
    setItemsModal({
      title: a.customerName,
      subtitle: `Order #${a.orderId.slice(-4)} · ${a.items.reduce((n, i) => n + (i.quantity || 1), 0)} items`,
      items: a.items.map((it) => ({
        name: it.product.name,
        image: it.product.image,
        quantity: it.quantity,
        weight: it.selectedWeight,
        cut: it.selectedCut,
        cleaning: it.selectedCleaning,
        unitPrice: getItemUnitPrice(it),
      })),
    });
  };

  const openAvailableItems = (o: AvailableOrder) => {
    setItemsModal({
      title: o.customerName,
      subtitle: `${o.area ? `${o.area} · ` : ""}Order #${o.id.slice(-4)}`,
      items: (o.items ?? []).map((it) => ({
        name: it.name,
        image: it.image,
        quantity: it.quantity,
        weight: it.weight,
        cut: it.cut,
        cleaning: it.cleaning,
        unitPrice: it.unitPrice,
      })),
    });
  };

  const pickupStatuses = active.filter((a) => a.status === "assigned" || a.status === "accepted");
  const outForDelivery = active.filter((a) => a.status === "picked_up");

  // Cards follow the optimized route order, not insertion order.
  const routeIndex = useMemo(
    () => new Map(routeStops.map((s, i) => [s.a.id, i])),
    [routeStops]
  );
  const orderedPickup = [...pickupStatuses].sort(
    (a, b) => (routeIndex.get(a.id) ?? 99) - (routeIndex.get(b.id) ?? 99)
  );
  const orderedOut = [...outForDelivery].sort(
    (a, b) => (routeIndex.get(a.id) ?? 99) - (routeIndex.get(b.id) ?? 99)
  );

  const initials = (boy?.name ?? "DP").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  if (loadingAssignments) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 className="mb-4 h-8 w-8 animate-spin text-muted" />
        <p className="text-sm text-muted">Loading deliveries...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-fresh via-emerald-600 to-brand-blue p-5 text-white shadow-lg">
        <div className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
        <div className="absolute right-10 top-12 h-16 w-16 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl font-extrabold backdrop-blur">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-white/80">Delivery Partner</p>
            <h1 className="truncate text-xl font-extrabold">{boy?.name ?? "Partner"}</h1>
            {boy?.area && <p className="text-xs text-white/70">{boy.area}</p>}
          </div>
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold backdrop-blur">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
            </span>
            On Duty
          </span>
        </div>
      </div>

      <EarningsCard />

      {/* Status summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border bg-surface p-3 shadow-sm">
          <p className="text-2xl font-extrabold tabular-nums">{active.length}</p>
          <p className="text-[10px] text-muted font-semibold uppercase tracking-wide">Active</p>
        </div>
        <div className="rounded-2xl border bg-surface p-3 shadow-sm">
          <p className="text-2xl font-extrabold tabular-nums text-brand-blue">{pickupStatuses.length}</p>
          <p className="text-[10px] text-muted font-semibold uppercase tracking-wide">Pickup</p>
        </div>
        <div className="rounded-2xl border bg-surface p-3 shadow-sm">
          <p className="text-2xl font-extrabold tabular-nums text-brand-fresh">{outForDelivery.length}</p>
          <p className="text-[10px] text-muted font-semibold uppercase tracking-wide">Out for Delivery</p>
        </div>
      </div>

      {/* GPS strip */}
      <div className={`flex items-center justify-between rounded-2xl border p-3.5 shadow-sm transition-all ${tracking ? "border-brand-fresh/30 bg-brand-fresh/5" : "border-brand-red/30 bg-brand-red/5"}`}>
        <div className="flex items-center gap-3">
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${tracking ? "bg-brand-fresh/10" : "bg-brand-red/10"}`}>
            <LocateFixed className={`h-4.5 w-4.5 ${tracking ? "text-brand-fresh" : "text-brand-red"}`} />
          </div>
          <div>
            <p className="text-xs font-bold text-foreground">Live Tracking</p>
            <p className="text-[10px] text-muted">
              {currentPosition
                ? `${currentPosition[0].toFixed(5)}, ${currentPosition[1].toFixed(5)}`
                : "Waiting for GPS signal while deliveries are active"}
            </p>
          </div>
        </div>
        {tracking ? (
          <span className="flex items-center gap-1.5 text-[10px] font-semibold text-brand-fresh bg-brand-fresh/10 px-2.5 py-1 rounded-full">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-fresh opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-fresh" />
            </span>
            GPS Live
          </span>
        ) : (
          <span className="text-[10px] font-semibold text-brand-red bg-brand-red/10 px-2.5 py-1 rounded-full">
            <Radio className="mr-0.5 inline h-3 w-3" /> GPS {gpsError ? "Error" : "Off"}
          </span>
        )}
      </div>
      {gpsError && (
        <p className="text-[10px] text-brand-red bg-brand-red/5 rounded-lg px-3 py-2">{gpsError}</p>
      )}

      {/* Open orders — any partner can accept before admin assignment */}
      <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10">
              <Inbox className="h-4 w-4 text-brand-blue" />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                Available near you
                <span className="rounded-full bg-brand-blue/10 px-1.5 py-0.5 text-[10px] font-bold text-brand-blue">
                  {available.length}
                </span>
              </p>
              <p className="truncate text-[10px] text-muted">
                Open orders — accept one to deliver it
              </p>
            </div>
          </div>
          <button
            onClick={loadAvailable}
            aria-label="Refresh open orders"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-white/5 hover:text-foreground"
          >
            <RefreshCw className={`h-4 w-4 ${availableLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {available.length === 0 ? (
          <p className="px-4 py-4 text-center text-xs text-muted">
            No open orders right now. New orders appear here automatically.
          </p>
        ) : (
          <ul className="divide-y divide-border/70">
            {available.map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue/10">
                  <ShoppingBag className="h-4 w-4 text-brand-blue" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {o.customerName}
                    {o.area && <span className="ml-1.5 font-normal text-muted">· {o.area}</span>}
                    <span className="ml-1.5 font-mono text-[10px] font-normal text-muted">
                      #{o.id.slice(-4)}
                    </span>
                  </p>
                  {o.items && o.items.length > 0 && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-foreground/80">
                      {o.items.map((it) => `${it.name}${it.weight ? ` (${it.weight})` : ""} ×${it.quantity}`).join(", ")}
                    </p>
                  )}
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted">
                    {o.distanceKm !== null && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="h-2.5 w-2.5" /> {o.distanceKm} km
                      </span>
                    )}
                    <span className="inline-flex items-center gap-0.5">
                      <Package className="h-2.5 w-2.5" /> {o.itemCount} item{o.itemCount === 1 ? "" : "s"}
                    </span>
                    <span className="font-semibold text-foreground">{formatPrice(o.total)}</span>
                    <span className={o.paymentStatus === "paid" ? "font-semibold text-brand-fresh" : "font-semibold text-brand-orange"}>
                      {o.paymentStatus === "paid" ? "Prepaid" : "COD"}
                    </span>
                    {o.deliverySlot && (
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" /> {o.deliverySlot}
                      </span>
                    )}
                    {o.landmark && <span className="truncate">near {o.landmark}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => openAvailableItems(o)}
                    aria-label="View items"
                    title="View items"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-brand-blue transition-colors hover:bg-brand-blue/10"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setPreviewOrder(o)}
                    aria-label="View delivery location"
                    title="View delivery location"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-brand-blue transition-colors hover:bg-brand-blue/10"
                  >
                    <MapPin className="h-4 w-4" />
                  </button>
                  <Button
                    variant="default"
                    size="sm"
                    disabled={claimingId === o.id}
                    onClick={() => handleClaim(o.id)}
                  >
                    {claimingId === o.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle className="mr-1 h-4 w-4" />
                    )}
                    Accept
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Map — accepted stops (route) + open orders, nearest stop first */}
      {(routeStats || available.length > 0) && (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
          <button
            onClick={() => setShowRoute((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            aria-expanded={showRoute}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-orange/10">
                <Route className="h-4 w-4 text-brand-orange" />
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-foreground">
                  My Route &amp; Open Orders
                  <span className="rounded-full bg-brand-orange/10 px-1.5 py-0.5 text-[10px] font-bold text-brand-orange">
                    {routeStops.length} stop{routeStops.length > 1 ? "s" : ""}
                  </span>
                  {available.length > 0 && (
                    <span className="rounded-full bg-brand-blue/10 px-1.5 py-0.5 text-[10px] font-bold text-brand-blue">
                      {available.length} open
                    </span>
                  )}
                </span>
                <span className="block truncate text-[10px] text-muted">
                  {routeStats
                    ? `${formatDistance(routeStats.totalKm)} total · ~${routeStats.minutes} min · nearest stop first`
                    : "No accepted stops yet — open orders are grey pins on the map"}
                </span>
              </span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-muted transition-transform ${showRoute ? "rotate-180" : ""}`}
            />
          </button>

          {showRoute && (
            <div className="border-t border-border/70">
              <div className="relative">
                <LiveMap
                  center={routeOrigin}
                  zoom={12}
                  markers={routeMarkers}
                  polylines={routePolyline}
                  className="h-[260px] w-full"
                />
                <div className="pointer-events-none absolute bottom-3 left-3 z-[1000] rounded-xl bg-white/90 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur">
                  {routeStats ? (
                    <>
                      {formatDistance(routeStats.totalKm)}
                      <span className="font-bold text-brand-orange"> · {routeStats.minutes} min</span>
                    </>
                  ) : (
                    <span className="text-muted">
                      {available.length} open order{available.length === 1 ? "" : "s"} nearby
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2.5 text-[10px] text-muted">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> You</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-500" /> Accepted</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-gray-400" /> Open order</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Hub</span>
              </div>

              {routeStops.length > 0 && (
                <div className="px-3 pt-3">
                  <a
                    href={buildMapsRoute(routeStops, routeOrigin)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-brand-orange/90"
                  >
                    <Navigation className="h-3.5 w-3.5" /> Navigate all {routeStops.length} stops
                  </a>
                </div>
              )}

              <ol className="space-y-1.5 p-3">
                <li className="flex items-center gap-2 text-[11px] text-muted">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[9px] font-bold ring-1 ring-border">
                    0
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    Start — {currentPosition ? "Your location" : "Hub (MCQF+GFQ, Siliguri)"}
                  </span>
                </li>
                {routeStops.map((s, i) => (
                  <li key={s.a.id} className="flex items-center gap-2 text-[11px]">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-orange text-[9px] font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {s.a.customerName}
                      <span className="text-muted"> · {s.a.address.area || s.a.address.line1}</span>
                    </span>
                    {routeStats && (
                      <span className="shrink-0 text-muted">{formatDistance(routeStats.legs[i])}</span>
                    )}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${s.pos[0]},${s.pos[1]}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-blue/10 text-brand-blue transition-colors hover:bg-brand-blue/20"
                      aria-label={`Navigate to stop ${i + 1}`}
                    >
                      <Navigation className="h-3 w-3" />
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* Deliveries */}
      {active.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border bg-surface py-16 text-center shadow-sm">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5">
            <ClipboardList className="h-7 w-7 text-muted" />
          </div>
          <p className="mt-3 text-sm font-bold text-foreground">No deliveries yet</p>
          <p className="mt-1 max-w-xs px-4 text-xs text-muted">
            Accept an order from &ldquo;Available near you&rdquo;, or wait for the shop to assign one.
          </p>
        </div>
      ) : (
        <>
          {orderedPickup.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted uppercase tracking-wide">
                <Package className="h-4 w-4" /> Pickup ({orderedPickup.length})
              </h3>
              {orderedPickup.map((a) => (
                <DeliveryCard key={a.id} a={a} currentPosition={currentPosition} customerLocations={customerLocations} onAccept={handleAcceptDelivery} onPickUp={handlePickUp} onComplete={handleComplete} onReject={setRejectFor} onViewItems={openAssignmentItems} />
              ))}
            </div>
          )}

          {orderedOut.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-brand-fresh uppercase tracking-wide">
                <Truck className="h-4 w-4" /> Out for Delivery ({orderedOut.length})
              </h3>
              {orderedOut.map((a) => (
                <DeliveryCard key={a.id} a={a} currentPosition={currentPosition} customerLocations={customerLocations} onAccept={handleAcceptDelivery} onPickUp={handlePickUp} onComplete={handleComplete} onReject={setRejectFor} onViewItems={openAssignmentItems} />
              ))}
            </div>
          )}
        </>
      )}

      {payModal && (
        <DeliveryPaymentModal
          a={payModal.a}
          mode={payModal.mode}
          amount={payAmount}
          setAmount={setPayAmount}
          submitting={submitting}
          onClose={() => setPayModal(null)}
          onConfirm={handleModalConfirm}
        />
      )}

      {itemsModal && (
        <ItemsModal
          title={itemsModal.title}
          subtitle={itemsModal.subtitle}
          items={itemsModal.items}
          onClose={() => setItemsModal(null)}
        />
      )}

      {previewOrder && (
        <div className="fixed inset-0 z-[1210] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={() => setPreviewOrder(null)}>
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-surface p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-blue/15">
                  <MapPin className="h-5 w-5 text-brand-blue" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">{previewOrder.customerName}</p>
                  <p className="text-[11px] text-muted">
                    {previewOrder.area ? `${previewOrder.area} · ` : ""}#{previewOrder.id.slice(-4)}
                    {previewOrder.distanceKm !== null ? ` · ${previewOrder.distanceKm} km away` : ""}
                  </p>
                </div>
              </div>
              <button onClick={() => setPreviewOrder(null)} className="rounded-lg p-1.5 text-muted transition-colors hover:bg-white/5 hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewOrder.lat != null && previewOrder.lng != null ? (
              <div className="mt-3 overflow-hidden rounded-xl border border-border">
                <LiveMap
                  center={[previewOrder.lat, previewOrder.lng]}
                  zoom={12}
                  markers={[
                    { position: [previewOrder.lat, previewOrder.lng], icon: "customer", label: "Selected drop-off" },
                    ...(currentPosition
                      ? [{ position: currentPosition, icon: "boy" as const, label: "You" }]
                      : []),
                    ...routeStops.map((s, i) => ({
                      position: s.pos,
                      icon: "active" as const,
                      label: `Your accepted stop ${i + 1} — ${s.a.customerName}`,
                    })),
                    ...available
                      .filter((o) => o.id !== previewOrder.id && o.lat != null && o.lng != null)
                      .map((o) => ({
                        position: [o.lat as number, o.lng as number] as [number, number],
                        icon: "order" as const,
                        label: `Open order — ${o.customerName}${o.area ? `, ${o.area}` : ""}`,
                      })),
                  ]}
                  className="h-52 w-full"
                />
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">
                This order has no map location. Check with the shop before accepting.
              </p>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-muted">Items</p>
                <p className="font-bold">{previewOrder.itemCount}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-muted">Order value</p>
                <p className="font-bold">{formatPrice(previewOrder.total)}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-muted">Payment</p>
                <p className="font-bold">{previewOrder.paymentStatus === "paid" ? "Prepaid" : "Cash on delivery"}</p>
              </div>
              <div className="rounded-xl bg-surface-2 p-3">
                <p className="text-muted">Slot</p>
                <p className="font-bold">{previewOrder.deliverySlot || "Direct"}</p>
              </div>
            </div>

            {previewOrder.items && previewOrder.items.length > 0 && (
              <div className="mt-3 rounded-xl border border-border p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Order items</p>
                <ul className="mt-2 space-y-2">
                  {previewOrder.items.map((it, i) => (
                    <li key={i} className="flex items-center gap-2.5">
                      {it.image ? (
                        <img src={it.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2">
                          <ImageIcon className="h-4 w-4 text-muted" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-foreground">
                          {it.name}{it.weight ? ` · ${it.weight}` : ""}
                        </p>
                        {typeof it.unitPrice === "number" && it.unitPrice > 0 && (
                          <p className="text-[10px] text-muted">{it.quantity} × {formatPrice(it.unitPrice)}</p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs font-semibold">×{it.quantity}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {previewOrder.landmark && (
              <p className="mt-3 text-xs text-muted">
                <span className="font-semibold text-foreground">Near:</span> {previewOrder.landmark}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setPreviewOrder(null)}>
                Close
              </Button>
              <Button
                variant="default"
                disabled={claimingId === previewOrder.id}
                onClick={() => handleClaim(previewOrder.id)}
              >
                {claimingId === previewOrder.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle className="mr-1 h-4 w-4" />
                )}
                Accept
              </Button>
            </div>
            <p className="mt-2 text-center text-[10px] text-muted">
              Phone number and exact door details appear after you accept.
            </p>
          </div>
        </div>
      )}

      {rejectFor && (
        <div className="fixed inset-0 z-[1210] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={() => setRejectFor(null)}>
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-surface p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-red/15">
                  <XCircle className="h-5 w-5 text-brand-red" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">Reject this order?</p>
                  <p className="text-[11px] text-muted">{rejectFor.orderId}</p>
                </div>
              </div>
              <button onClick={() => setRejectFor(null)} className="rounded-lg p-1.5 text-muted transition-colors hover:bg-white/5 hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs text-muted">
              The order goes back to the open pool so the shop can assign another partner.
              You won&apos;t be offered it again automatically.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {["Too far", "No vehicle", "Out of area", "Order too large"].map((r) => (
                <button
                  key={r}
                  onClick={() => setRejectReason(r)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    rejectReason === r
                      ? "border-brand-red bg-brand-red/10 text-brand-red"
                      : "border-border text-muted hover:bg-white/5"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <label className="mt-4 block text-xs font-medium text-muted">
              Note (optional)
            </label>
            <textarea
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              maxLength={160}
              rows={2}
              placeholder="Anything the shop should know..."
              className="mt-1 w-full resize-none rounded-xl border border-border bg-surface px-4 py-3 text-xs text-foreground outline-none placeholder:text-muted/50 focus:border-brand-red/40"
            />

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setRejectFor(null)} disabled={rejecting}>
                Keep Order
              </Button>
              <Button variant="destructive" onClick={handleRejectConfirm} disabled={rejecting}>
                {rejecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                Reject Order
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}