"use client";

import { useMemo, useState } from "react";
import { X, Plus, Trash2, Loader2, MapPin, Search, User, Phone, Package, MessageCircle, CheckCircle } from "lucide-react";
import { formatPrice, getAvailableWeights, getPriceForWeight, getItemLineTotal } from "@/lib/utils";
import { distanceFromStore, getDeliveryFeeForDistance } from "@/lib/delivery-zone";
import { useToast } from "@/components/ui/toaster";
import type { Product, CartItem } from "@/types";

interface ManualOrderModalProps {
  products: Product[];
  onClose: () => void;
  onSaved: () => void;
}

interface ManualItem {
  product: Product;
  quantity: number;
  selectedWeight?: string;
  selectedCut?: string;
  selectedCleaning?: string;
  unitPrice: number;
}

interface GeoPoint {
  lat: number;
  lng: number;
  area: string;
  city: string;
  pincode: string;
}

export default function ManualOrderModal({ products, onClose, onSaved }: ManualOrderModalProps) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ManualItem[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [geo, setGeo] = useState<GeoPoint | null>(null);
  const [geoStatus, setGeoStatus] = useState<"idle" | "loading" | "found" | "notfound">("idle");
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products.slice(0, 30);
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.category?.includes(q));
  }, [products, search]);

  const subtotal = items.reduce((sum, i) => sum + getItemLineTotal(i), 0);
  const distanceKm = geo ? distanceFromStore(geo.lat, geo.lng) : null;
  const deliveryFeeNum = distanceKm !== null ? getDeliveryFeeForDistance(distanceKm, subtotal) : 0;
  const total = subtotal + deliveryFeeNum;
  const valid =
    customerName.trim().length > 0 &&
    customerPhone.trim().length >= 10 &&
    line1.trim().length > 0 &&
    items.length > 0 &&
    total > 0;

  const addItem = (p: Product) => {
    const w = getAvailableWeights(p.price, p.category, p.weight, p.weightPrices)[0];
    setItems((prev) => [...prev, { product: p, quantity: 1, selectedWeight: w, unitPrice: getPriceForWeight(p.price, w, p.weightPrices) }]);
  };

  const updateItem = (idx: number, patch: Partial<ManualItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeItem = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx));

  const toCartItems = (): CartItem[] =>
    items.map((i) => ({
      product: i.product,
      quantity: i.quantity,
      selectedWeight: i.selectedWeight,
      selectedCut: i.selectedCut,
      selectedCleaning: i.selectedCleaning,
    }));

  /** Find coordinates for the typed address so the route map + distance fee still work. */
  const geocodeAddress = async (): Promise<GeoPoint | null> => {
    const q = line1.trim();
    if (q.length < 5) return null;
    setGeoStatus("loading");
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setGeo(null);
        setGeoStatus("notfound");
        return null;
      }
      const json = await res.json();
      const g: GeoPoint = {
        lat: Number(json.lat),
        lng: Number(json.lng),
        area: String(json.address?.area ?? ""),
        city: String(json.address?.city ?? "Siliguri") || "Siliguri",
        pincode: String(json.address?.pincode ?? ""),
      };
      if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) {
        setGeo(null);
        setGeoStatus("notfound");
        return null;
      }
      setGeo(g);
      setGeoStatus("found");
      return g;
    } catch {
      setGeo(null);
      setGeoStatus("notfound");
      return null;
    }
  };

  const handleSave = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const id = "SFM-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    try {
      const g = geo ?? (await geocodeAddress());
      const dist = g ? distanceFromStore(g.lat, g.lng) : null;
      const fee = dist !== null ? getDeliveryFeeForDistance(dist, subtotal) : 0;
      const orderTotal = Math.round((subtotal + fee) * 100) / 100;

      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          items: toCartItems(),
          total: orderTotal,
          subtotal: Math.round(subtotal * 100) / 100,
          delivery_fee: fee,
          extra_charges: 0,
          order_source: "manual",
          order_notes: "",
          delivery_slot: null,
          status: "received",
          delivery_status: "pending",
          payment_method: "cod",
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: "",
          address_snapshot: {
            id: id + "-addr",
            label: "Delivery",
            line1,
            area: g?.area || undefined,
            city: g?.city || "Siliguri",
            pincode: g?.pincode || "",
            lat: g?.lat ?? undefined,
            lng: g?.lng ?? undefined,
            isDefault: false,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Order creation failed");
      }
      toast.add("Manual order created — assign a delivery partner in Route Planner", "success");
      onSaved();
      onClose();
    } catch (e) {
      toast.add(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-start justify-center bg-black/60 p-2 sm:p-4 overflow-y-auto" onClick={onClose}>
      <div
        className="w-full max-w-xl rounded-2xl border border-white/10 bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-fresh/15">
              <MessageCircle className="h-5 w-5 text-brand-fresh" />
            </div>
            <div>
              <p className="text-sm font-bold">New Manual Order</p>
              <p className="text-[11px] text-muted">WhatsApp · call · offline — not from the website</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-white/5 hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ── Customer ── */}
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
            <User className="h-4 w-4 shrink-0 text-muted" />
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Name *" className="w-full bg-transparent text-sm outline-none placeholder:text-muted/50" />
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
            <Phone className="h-4 w-4 shrink-0 text-muted" />
            <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Phone number *" inputMode="tel" className="w-full bg-transparent text-sm outline-none placeholder:text-muted/50" />
          </div>
        </div>

        {/* ── Address ── */}
        <div className="mt-2">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
            <MapPin className="h-4 w-4 shrink-0 text-muted" />
            <input
              value={line1}
              onChange={(e) => {
                setLine1(e.target.value);
                setGeo(null);
                setGeoStatus("idle");
              }}
              onBlur={() => {
                if (!geo && line1.trim().length >= 5) void geocodeAddress();
              }}
              placeholder="Address line 1 *"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted/50"
            />
          </div>
          {geoStatus === "loading" && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
              <Loader2 className="h-3 w-3 animate-spin" /> Looking up location…
            </p>
          )}
          {geoStatus === "found" && geo && distanceKm !== null && (
            <p className="mt-1.5 text-[11px] font-medium text-brand-fresh">
              📍 {geo.area || geo.city}{geo.pincode ? ` · ${geo.pincode}` : ""} · {distanceKm.toFixed(1)} km from hub
            </p>
          )}
          {geoStatus === "notfound" && (
            <p className="mt-1.5 text-[11px] text-muted">
              Location not found — delivery fee will be ₹0. You can still create the order.
            </p>
          )}
        </div>

        {/* ── Products ── */}
        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Products</p>
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products to add…" className="w-full bg-transparent text-sm outline-none placeholder:text-muted/50" />
          </div>
          <div className="mt-2 max-h-36 space-y-1 overflow-y-auto pr-1">
            {filtered.length === 0 && <p className="py-4 text-center text-xs text-muted">No products match.</p>}
            {filtered.map((p) => (
              <button
                key={p.id}
                onClick={() => addItem(p)}
                className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-surface px-3 py-2 text-left text-sm hover:border-brand-fresh/40 hover:bg-brand-fresh/5"
              >
                {p.image ? (
                  <img src={p.image} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5"><Package className="h-4 w-4 text-muted" /></div>
                )}
                <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                <span className="shrink-0 text-xs text-muted">{formatPrice(p.price)}/{p.unit || "kg"}</span>
                <Plus className="h-4 w-4 shrink-0 text-brand-fresh" />
              </button>
            ))}
          </div>

          {items.length > 0 && (
            <div className="mt-3 space-y-2">
              {items.map((it, idx) => {
                const weights = getAvailableWeights(it.product.price, it.product.category, it.product.weight, it.product.weightPrices);
                return (
                  <div key={idx} className="rounded-xl border border-border bg-white/5 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {it.product.image ? (
                          <img src={it.product.image} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface"><Package className="h-4 w-4 text-muted" /></div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{it.product.name}</p>
                          <p className="text-[11px] text-muted">{formatPrice(it.unitPrice)} each</p>
                        </div>
                      </div>
                      <button onClick={() => removeItem(idx)} className="rounded-lg p-1 text-brand-red hover:bg-brand-red/10">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <select
                        value={it.selectedWeight ?? ""}
                        onChange={(e) => updateItem(idx, { selectedWeight: e.target.value || undefined, unitPrice: getPriceForWeight(it.product.price, e.target.value || undefined, it.product.weightPrices) })}
                        className="rounded-lg border border-border bg-surface px-2 py-1 text-xs outline-none"
                      >
                        {weights.map((w) => (
                          <option key={w} value={w}>{w}{it.product.weightPrices && it.product.weightPrices.length > 0 ? ` · ${formatPrice(getPriceForWeight(it.product.price, w, it.product.weightPrices))}` : ""}</option>
                        ))}
                      </select>
                      {it.product.cuts && it.product.cuts.length > 0 && (
                        <select value={it.selectedCut ?? ""} onChange={(e) => updateItem(idx, { selectedCut: e.target.value || undefined })} className="rounded-lg border border-border bg-surface px-2 py-1 text-xs outline-none">
                          <option value="">Cut: Any</option>
                          {it.product.cuts.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      )}
                      {it.product.cleaningOptions && it.product.cleaningOptions.length > 0 && (
                        <select value={it.selectedCleaning ?? ""} onChange={(e) => updateItem(idx, { selectedCleaning: e.target.value || undefined })} className="rounded-lg border border-border bg-surface px-2 py-1 text-xs outline-none">
                          <option value="">Cleaning: Any</option>
                          {it.product.cleaningOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      )}
                      <div className="ml-auto flex items-center gap-2">
                        <button onClick={() => updateItem(idx, { quantity: Math.max(1, it.quantity - 1) })} className="h-7 w-7 rounded-lg border border-border text-sm font-bold hover:bg-white/5">−</button>
                        <input
                          type="number"
                          min={1}
                          value={it.quantity}
                          onChange={(e) => updateItem(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-12 rounded-lg border border-border bg-surface px-2 py-1 text-center text-sm outline-none"
                        />
                        <button onClick={() => updateItem(idx, { quantity: it.quantity + 1 })} className="h-7 w-7 rounded-lg border border-border text-sm font-bold hover:bg-white/5">+</button>
                        <span className="w-16 text-right text-sm font-bold">{formatPrice(getItemLineTotal(it))}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Total & submit ── */}
        <div className="mt-5 rounded-xl border border-border bg-white/5 p-3 text-sm">
          <div className="flex justify-between text-muted"><span>Subtotal ({items.reduce((n, i) => n + i.quantity, 0)} items)</span><span>{formatPrice(subtotal)}</span></div>
          <div className="mt-1 flex justify-between text-muted">
            <span>Delivery fee{geo ? " (auto)" : ""}</span>
            <span>{formatPrice(deliveryFeeNum)}</span>
          </div>
          <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-extrabold">
            <span>Total</span><span>{formatPrice(total)}</span>
          </div>
        </div>

        {!valid && (
          <p className="mt-2 text-[11px] text-muted">
            {customerName.trim().length === 0 && "Add a customer name. "}
            {customerPhone.trim().length < 10 && "Add a 10-digit phone. "}
            {line1.trim().length === 0 && "Add an address line. "}
            {items.length === 0 && "Add at least one product. "}
          </p>
        )}

        <div className="mt-4 flex gap-2">
          <button
            onClick={handleSave}
            disabled={!valid || saving}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-brand-fresh px-6 py-3 text-sm font-extrabold text-white shadow-md transition-all hover:bg-brand-fresh/90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
            {saving ? "Creating…" : "Create COD order"}
          </button>
          <button onClick={onClose} className="rounded-full border border-border px-6 py-3 text-sm font-semibold text-muted hover:bg-white/5">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
