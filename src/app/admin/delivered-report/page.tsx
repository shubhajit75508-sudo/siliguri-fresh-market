"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft, ChevronRight, Download, FileText, Loader2, RefreshCw, Package, Truck, Banknote, QrCode, Wallet, Share2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { formatPrice } from "@/lib/utils";
import { exportDeliveredReportPdf, shareDeliveredReportPdf } from "@/lib/delivered-report-pdf";
import {
  formatReportTime,
  todayIST,
  type DeliveredReport,
  type ReportPaymentType,
} from "@/lib/delivered-report";

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function prettyDate(date: string): string {
  return new Date(`${date}T00:00:00+05:30`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const payVariant: Record<ReportPaymentType, "orange" | "blue" | "fresh"> = {
  cash: "orange",
  upi: "blue",
  prepaid: "fresh",
};
const payLabel: Record<ReportPaymentType, string> = {
  cash: "Cash",
  upi: "UPI",
  prepaid: "Prepaid",
};

export default function DeliveredReportPage() {
  const toast = useToast();
  const today = todayIST();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);

  const {
    data: report,
    isLoading: loading,
    isFetching,
    error: queryError,
    refetch,
  } = useQuery<DeliveredReport>({
    queryKey: ["delivered-report", from, to],
    queryFn: async () => {
      const qs =
        from === to
          ? `date=${encodeURIComponent(from)}`
          : `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const res = await fetch(`/api/admin/delivered-report?${qs}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to load report");
      return json as DeliveredReport;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const error = queryError
    ? queryError instanceof Error
      ? queryError.message
      : "Failed to load report"
    : "";

  const presetStart = (days: number) => (days <= 1 ? today : shiftDate(today, -(days - 1)));
  const activeDays =
    to === today
      ? from === today
        ? 1
        : from === shiftDate(today, -6)
        ? 7
        : from === shiftDate(today, -29)
        ? 30
        : 0
      : 0;

  const applyPreset = (days: number) => {
    setFrom(presetStart(days));
    setTo(today);
  };

  const shiftRange = (days: number) => {
    const nf = shiftDate(from, days);
    const nt = shiftDate(to, days);
    if (nt > today) return;
    setFrom(nf);
    setTo(nt);
  };

  const periodLabel =
    from === to ? prettyDate(from) : `${prettyDate(from)} — ${prettyDate(to)}`;

  const handleCsv = () => {
    if (!report) return;
    const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = [
      "Date", "Delivered Time", "Order ID", "Customer", "Phone", "Area", "Delivery Boy", "Source",
      "Payment Type", "Collected Amount", "Product", "Weight/Cut/Cleaning", "Qty", "Unit Price", "Line Total", "Order Total",
    ];
    const rows: string[] = [];
    for (const o of report.orders) {
      const items = o.items.length > 0 ? o.items : [{ name: "", quantity: 0, unitPrice: 0, lineTotal: 0, weight: undefined, cut: undefined, cleaning: undefined }];
      for (const it of items) {
        rows.push([
          o.deliveredAt.slice(0, 10),
          formatReportTime(o.deliveredAt),
          o.id,
          o.customerName,
          o.customerPhone,
          o.area || o.addressLine,
          o.deliveryBoyName,
          o.orderSource === "manual" ? "Manual" : "Website",
          payLabel[o.paymentType],
          o.collectedAmount,
          it.name,
          [it.weight, it.cut, it.cleaning].filter(Boolean).join(" / "),
          it.quantity,
          it.unitPrice,
          it.lineTotal,
          o.total,
        ].map(q).join(","));
      }
    }
    const csv = "\uFEFF" + [header.map(q).join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = report.from === report.to
      ? `delivered-report-${report.from}.csv`
      : `delivered-report-${report.from}_to_${report.to}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.add("CSV exported", "success");
  };

  const handlePdf = async () => {
    if (!report || exporting) return;
    setExporting(true);
    try {
      await exportDeliveredReportPdf(report);
      toast.add("PDF exported", "success");
    } catch {
      toast.add("Could not export PDF — try again", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleShare = async () => {
    if (!report || sharing) return;
    setSharing(true);
    try {
      const result = await shareDeliveredReportPdf(report);
      if (result === "fallback") {
        toast.add("PDF downloaded — WhatsApp opened with the summary", "success");
      }
    } catch {
      toast.add("Could not prepare the PDF — try again", "error");
    } finally {
      setSharing(false);
    }
  };

  const s = report?.summary;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Delivered Report</h2>
          <p className="text-sm text-muted">
            {periodLabel} · every delivered order (website + manual) with items, payment mode and delivery partner
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-1">
            <button
              onClick={() => shiftRange(-1)}
              aria-label="Previous period"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/5 hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                setFrom(v);
                if (v > to) setTo(v);
              }}
              className="rounded-lg bg-transparent px-1 text-xs font-semibold text-foreground outline-none"
            />
            <span className="text-xs text-muted">→</span>
            <input
              type="date"
              value={to}
              min={from}
              max={today}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                setTo(v);
                if (v < from) setFrom(v);
              }}
              className="rounded-lg bg-transparent px-1 text-xs font-semibold text-foreground outline-none"
            />
            <button
              onClick={() => shiftRange(1)}
              disabled={to >= today}
              aria-label="Next period"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/5 hover:text-foreground disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {[1, 7, 30].map((d) => (
            <Button
              key={d}
              variant={activeDays === d ? "default" : "outline"}
              onClick={() => applyPreset(d)}
            >
              {d === 1 ? "Today" : `${d} days`}
            </Button>
          ))}
          <Button variant="outline" onClick={() => void refetch()} disabled={isFetching} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
          <Button variant="outline" onClick={handleCsv} disabled={!report || loading}>
            <Download className="mr-1 h-4 w-4" /> CSV
          </Button>
          <Button variant="outline" onClick={handleShare} disabled={!report || loading || sharing}>
            {sharing ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Share2 className="mr-1 h-4 w-4" />}
            Share
          </Button>
          <Button onClick={handlePdf} disabled={!report || loading || exporting}>
            {exporting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileText className="mr-1 h-4 w-4" />}
            Export PDF
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-brand-red/30 bg-brand-red/5 p-6 text-center text-sm text-brand-red">
          {error}
        </div>
      ) : !report ? null : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted"><Package className="h-3.5 w-3.5" /> Orders</p>
              <p className="mt-1 text-2xl font-extrabold">{s!.totalOrders}</p>
              <p className="text-[11px] text-muted">{s!.totalItems} items</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted"><Wallet className="h-3.5 w-3.5" /> Total sales</p>
              <p className="mt-1 text-2xl font-extrabold text-brand-fresh">{formatPrice(s!.totalSales)}</p>
              <p className="text-[11px] text-muted">Fees {formatPrice(s!.deliveryFees)}</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted"><Banknote className="h-3.5 w-3.5" /> Cash</p>
              <p className="mt-1 text-2xl font-extrabold text-brand-orange">{formatPrice(s!.cashAmount)}</p>
              <p className="text-[11px] text-muted">{s!.cashOrders} orders</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted"><QrCode className="h-3.5 w-3.5" /> UPI collected</p>
              <p className="mt-1 text-2xl font-extrabold text-brand-blue">{formatPrice(s!.upiAmount)}</p>
              <p className="text-[11px] text-muted">{s!.upiOrders} orders</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted"><Wallet className="h-3.5 w-3.5" /> Prepaid</p>
              <p className="mt-1 text-2xl font-extrabold text-brand-purple">{formatPrice(s!.prepaidAmount)}</p>
              <p className="text-[11px] text-muted">{s!.prepaidOrders} orders</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/5 px-3 py-1 font-medium text-muted">
              Website orders: <b className="text-foreground">{s!.siteOrders}</b>
            </span>
            <span className="rounded-full bg-brand-orange/10 px-3 py-1 font-medium text-brand-orange">
              Manual orders: <b>{s!.manualOrders}</b>
            </span>
          </div>

          {/* Products sold */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-muted">
              <Package className="h-4 w-4" /> Products sold ({report.byProduct.length})
            </h3>
            {report.byProduct.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-6 text-center text-sm text-muted">
                No products sold in this period.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-white/5 text-left text-[10px] font-bold uppercase tracking-wide text-muted">
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-center">Qty</th>
                        <th className="px-4 py-2.5 text-center">Orders</th>
                        <th className="px-4 py-2.5 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byProduct.map((p, i) => (
                        <tr key={p.name} className="border-b border-border/60 last:border-0">
                          <td className="px-4 py-2.5 text-xs font-medium text-foreground">
                            <span className="mr-1.5 text-muted">{i + 1}.</span>
                            {p.name}
                          </td>
                          <td className="px-4 py-2.5 text-center text-xs tabular-nums">{p.quantity}</td>
                          <td className="px-4 py-2.5 text-center text-xs tabular-nums text-muted">{p.orders}</td>
                          <td className="px-4 py-2.5 text-right text-xs font-bold tabular-nums">{formatPrice(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Delivery partners */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-muted">
              <Truck className="h-4 w-4" /> Delivery partners ({report.byBoy.length})
            </h3>
            {report.byBoy.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-6 text-center text-sm text-muted">
                No deliveries in this period.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {report.byBoy.map((b) => (
                  <div key={b.boyId} className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-bold text-foreground">{b.boyName}</p>
                      <Badge variant="fresh">{b.orders} order{b.orders === 1 ? "" : "s"}</Badge>
                    </div>
                    <p className="mt-1.5 text-2xl font-extrabold tabular-nums">{formatPrice(b.totalAmount)}</p>
                    <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                      <div className="rounded-lg bg-brand-orange/10 p-2">
                        <p className="font-semibold text-brand-orange">Cash</p>
                        <p className="text-muted">{b.cashOrders} · {formatPrice(b.cashAmount)}</p>
                      </div>
                      <div className="rounded-lg bg-brand-blue/10 p-2">
                        <p className="font-semibold text-brand-blue">UPI</p>
                        <p className="text-muted">{b.upiOrders} · {formatPrice(b.upiAmount)}</p>
                      </div>
                      <div className="rounded-lg bg-brand-fresh/10 p-2">
                        <p className="font-semibold text-brand-fresh">Prepaid</p>
                        <p className="text-muted">{b.prepaidOrders} · {formatPrice(b.prepaidAmount)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Orders */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-muted">
              <Package className="h-4 w-4" /> Delivered orders ({report.orders.length})
            </h3>
            {report.orders.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                No delivered orders for {periodLabel}.
              </div>
            ) : (
              <div className="space-y-3">
                {report.orders.map((o) => (
                  <div key={o.id} className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-foreground">
                          {o.customerName}
                          <span className="ml-2 text-xs font-normal text-muted">{o.customerPhone}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {[o.area || o.addressLine, formatReportTime(o.deliveredAt), `By ${o.deliveryBoyName}`].filter(Boolean).join(" · ")}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted">{o.id}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {o.orderSource === "manual" && <Badge variant="orange">Manual</Badge>}
                        <Badge variant={payVariant[o.paymentType]}>
                          {payLabel[o.paymentType]} {formatPrice(o.collectedAmount)}
                        </Badge>
                        <span className="text-sm font-extrabold tabular-nums">{formatPrice(o.total)}</span>
                      </div>
                    </div>

                    <ul className="mt-3 space-y-1.5">
                      {o.items.map((it, i) => (
                        <li key={i} className="flex items-center gap-2.5 rounded-xl bg-white/5 p-2.5 text-xs">
                          {it.image ? (
                            <img src={it.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface">
                              <Package className="h-4 w-4 text-muted" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-foreground">{it.name}</p>
                            {(it.weight || it.cut || it.cleaning) && (
                              <p className="text-[10px] text-muted">{[it.weight, it.cut, it.cleaning].filter(Boolean).join(" · ")}</p>
                            )}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-muted">{it.quantity} × {formatPrice(it.unitPrice)}</p>
                            <p className="font-bold text-foreground">{formatPrice(it.lineTotal)}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
