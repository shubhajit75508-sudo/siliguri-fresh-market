"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft, ChevronRight, Download, FileText, Loader2, RefreshCw, Package, Truck, Banknote, QrCode, Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { formatPrice } from "@/lib/utils";
import { exportDeliveredReportPdf } from "@/lib/delivered-report-pdf";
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
  const [date, setDate] = useState(today);
  const [exporting, setExporting] = useState(false);

  const {
    data: report,
    isLoading: loading,
    isFetching,
    error: queryError,
    refetch,
  } = useQuery<DeliveredReport>({
    queryKey: ["delivered-report", date],
    queryFn: async () => {
      const res = await fetch(`/api/admin/delivered-report?date=${encodeURIComponent(date)}`);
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

  const goToDate = (d: string) => {
    if (d && d !== date) setDate(d);
  };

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
    a.download = `delivered-report-${report.date}.csv`;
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

  const s = report?.summary;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Delivered Report</h2>
          <p className="text-sm text-muted">
            One day · every delivered order (website + manual) with items, payment mode and delivery partner
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-1">
            <button
              onClick={() => goToDate(shiftDate(date, -1))}
              aria-label="Previous day"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/5 hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={date}
              max={today}
              onChange={(e) => e.target.value && goToDate(e.target.value)}
              className="rounded-lg bg-transparent px-1 text-sm font-semibold text-foreground outline-none"
            />
            <button
              onClick={() => goToDate(shiftDate(date, 1))}
              disabled={date >= today}
              aria-label="Next day"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/5 hover:text-foreground disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {date !== today && (
            <Button variant="outline" onClick={() => goToDate(today)}>Today</Button>
          )}
          <Button variant="outline" onClick={() => void refetch()} disabled={isFetching} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
          <Button variant="outline" onClick={handleCsv} disabled={!report || loading}>
            <Download className="mr-1 h-4 w-4" /> CSV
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

          {/* Delivery partners */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-muted">
              <Truck className="h-4 w-4" /> Delivery partners ({report.byBoy.length})
            </h3>
            {report.byBoy.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-6 text-center text-sm text-muted">
                No deliveries on this date.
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
                No delivered orders on {date}.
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
