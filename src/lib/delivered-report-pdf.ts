import type { DeliveredReport } from "@/lib/delivered-report";
import { formatReportTime } from "@/lib/delivered-report";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function money(n: number): string {
  return `\u20B9${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function prettyDate(date: string): string {
  const d = new Date(`${date}T00:00:00+05:30`);
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function buildReportHtml(report: DeliveredReport): string {
  const s = report.summary;

  const summaryCard = (label: string, value: string, sub: string, color: string) => `
    <div style="flex:1;min-width:140px;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;background:#ffffff;">
      <p style="margin:0;font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6b7280;">${esc(label)}</p>
      <p style="margin:6px 0 2px;font-size:20px;font-weight:800;color:${color};">${esc(value)}</p>
      <p style="margin:0;font-size:10px;color:#6b7280;">${esc(sub)}</p>
    </div>`;

  const boyRows = report.byBoy
    .map(
      (b) => `
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid #eef0f2;font-size:12px;font-weight:600;color:#111827;">${esc(b.boyName)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eef0f2;font-size:12px;text-align:center;">${b.orders}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eef0f2;font-size:12px;text-align:right;">${b.cashOrders} · ${money(b.cashAmount)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eef0f2;font-size:12px;text-align:right;">${b.upiOrders} · ${money(b.upiAmount)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eef0f2;font-size:12px;text-align:right;">${b.prepaidOrders} · ${money(b.prepaidAmount)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eef0f2;font-size:12px;text-align:right;font-weight:700;color:#2D7D3A;">${money(b.totalAmount)}</td>
      </tr>`
    )
    .join("");

  const paymentLabel: Record<string, string> = { cash: "Cash", upi: "UPI", prepaid: "Prepaid" };
  const paymentColor: Record<string, string> = { cash: "#b45309", upi: "#1d4ed8", prepaid: "#2D7D3A" };

  const orderBlocks = report.orders
    .map((o, idx) => {
      const itemRows = o.items
        .map(
          (it) => `
          <tr>
            <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;font-size:11px;color:#111827;">
              ${esc(it.name)}
              ${it.weight || it.cut || it.cleaning ? `<span style="color:#6b7280;"> — ${esc([it.weight, it.cut, it.cleaning].filter(Boolean).join(" · "))}</span>` : ""}
            </td>
            <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;font-size:11px;text-align:center;">${it.quantity}</td>
            <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;font-size:11px;text-align:right;">${money(it.unitPrice)}</td>
            <td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;font-size:11px;text-align:right;font-weight:600;">${money(it.lineTotal)}</td>
          </tr>`
        )
        .join("");

      return `
      <div style="margin-top:12px;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;page-break-inside:avoid;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:#f8fafc;border-bottom:1px solid #e5e7eb;">
          <div style="min-width:0;">
            <span style="font-size:11px;font-weight:800;color:#111827;">${idx + 1}. ${esc(o.customerName)}</span>
            <span style="font-size:10px;color:#6b7280;margin-left:6px;">${esc(o.customerPhone)}</span>
            ${o.area || o.addressLine ? `<span style="font-size:10px;color:#6b7280;margin-left:6px;">· ${esc(o.area || o.addressLine)}</span>` : ""}
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <span style="font-size:10px;font-weight:700;color:${paymentColor[o.paymentType]};">${paymentLabel[o.paymentType]} ${money(o.collectedAmount)}</span>
            <span style="font-size:10px;color:#6b7280;margin-left:6px;">Total ${money(o.total)}</span>
          </div>
        </div>
        <div style="padding:6px 10px;display:flex;justify-content:space-between;gap:8px;font-size:9.5px;color:#6b7280;">
          <span>Order ${esc(o.id)} · Delivered ${esc(formatReportTime(o.deliveredAt))} · By ${esc(o.deliveryBoyName)}</span>
          <span>${o.orderSource === "manual" ? "Manual order" : "Website order"}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="background:#ffffff;">
              <th style="padding:4px 8px;text-align:left;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Product</th>
              <th style="padding:4px 8px;text-align:center;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Qty</th>
              <th style="padding:4px 8px;text-align:right;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Rate</th>
              <th style="padding:4px 8px;text-align:right;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Amount</th>
            </tr>
          </thead>
          <tbody>${itemRows}</tbody>
        </table>
      </div>`;
    })
    .join("");

  const productRows = report.byProduct
    .slice(0, 80)
    .map(
      (p) => `
      <tr>
        <td style="padding:6px 10px;border-bottom:1px solid #eef0f2;font-size:11px;color:#111827;">${esc(p.name)}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #eef0f2;font-size:11px;text-align:center;">${p.quantity}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #eef0f2;font-size:11px;text-align:center;">${p.orders}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #eef0f2;font-size:11px;text-align:right;font-weight:700;color:#2D7D3A;">${money(p.revenue)}</td>
      </tr>`
    )
    .join("");

  const productsSection =
    report.byProduct.length === 0
      ? ""
      : `<h2 style="margin:22px 0 8px;font-size:14px;font-weight:800;color:#111827;">Products sold (${report.byProduct.length})</h2>
    <div style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;background:#ffffff;">
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="padding:8px 10px;text-align:left;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Product</th>
            <th style="padding:8px 10px;text-align:center;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Qty</th>
            <th style="padding:8px 10px;text-align:center;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Orders</th>
            <th style="padding:8px 10px;text-align:right;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Revenue</th>
          </tr>
        </thead>
        <tbody>${productRows}</tbody>
      </table>
    </div>`;

  return `
  <div style="width:820px;padding:36px 40px;background:#f1f5f1;font-family:Inter,Arial,sans-serif;color:#111827;">
    <div style="background:linear-gradient(135deg,#1F6230,#2D7D3A);border-radius:16px;padding:22px 24px;color:#ffffff;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
        <div>
          <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;opacity:.85;">Siliguri Freshmart</p>
          <h1 style="margin:6px 0 0;font-size:24px;font-weight:800;letter-spacing:-.01em;">Delivered Report</h1>
          <p style="margin:6px 0 0;font-size:13px;opacity:.9;">${esc(report.from === report.to ? prettyDate(report.from) : `${prettyDate(report.from)} — ${prettyDate(report.to)}`)}</p>
        </div>
        <div style="text-align:right;font-size:11px;opacity:.85;">
          <p style="margin:0;">Generated</p>
          <p style="margin:2px 0 0;font-weight:700;">${esc(new Date().toLocaleString("en-IN"))}</p>
        </div>
      </div>
    </div>

    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
      ${summaryCard("Orders", String(s.totalOrders), `${s.totalItems} items delivered`, "#111827")}
      ${summaryCard("Total Sales", money(s.totalSales), `Delivery fees ${money(s.deliveryFees)}`, "#2D7D3A")}
      ${summaryCard("Cash", money(s.cashAmount), `${s.cashOrders} orders`, "#b45309")}
      ${summaryCard("UPI collected", money(s.upiAmount), `${s.upiOrders} orders`, "#1d4ed8")}
      ${summaryCard("Prepaid", money(s.prepaidAmount), `${s.prepaidOrders} orders`, "#6d28d9")}
    </div>
    <div style="display:flex;gap:10px;margin-top:10px;">
      ${summaryCard("Manual orders", String(s.manualOrders), "Phone / WhatsApp / offline", "#111827")}
      ${summaryCard("Website orders", String(s.siteOrders), "siligurifreshmart.com", "#111827")}
    </div>

    ${productsSection}

    <h2 style="margin:22px 0 8px;font-size:14px;font-weight:800;color:#111827;">Delivery partners</h2>
    ${
      report.byBoy.length === 0
        ? `<p style="font-size:12px;color:#6b7280;">No deliveries on this day.</p>`
        : `<div style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;background:#ffffff;">
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="padding:8px 10px;text-align:left;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Partner</th>
            <th style="padding:8px 10px;text-align:center;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Orders</th>
            <th style="padding:8px 10px;text-align:right;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Cash</th>
            <th style="padding:8px 10px;text-align:right;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">UPI</th>
            <th style="padding:8px 10px;text-align:right;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Prepaid</th>
            <th style="padding:8px 10px;text-align:right;font-size:9px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.05em;">Total</th>
          </tr>
        </thead>
        <tbody>${boyRows}</tbody>
      </table>
    </div>`
    }

    <h2 style="margin:22px 0 4px;font-size:14px;font-weight:800;color:#111827;">Delivered orders (${report.orders.length})</h2>
    ${orderBlocks || `<p style="font-size:12px;color:#6b7280;">No delivered orders on this date.</p>`}

    <p style="margin:22px 0 0;text-align:center;font-size:9px;color:#9ca3af;">Siliguri Freshmart · MCQF+GFQ, Siliguri · Daily delivered report</p>
  </div>`;
}

async function buildReportPdf(report: DeliveredReport): Promise<{ blob: Blob; filename: string }> {
  const [jsPDFMod, html2canvasMod] = await Promise.all([
    import("jspdf"),
    import("html2canvas"),
  ]);
  const jsPDF = (jsPDFMod.default ?? jsPDFMod) as unknown as new () => {
    internal: { pageSize: { getWidth: () => number; getHeight: () => number } };
    addImage: (...args: unknown[]) => void;
    addPage: () => void;
    save: (name: string) => void;
    output: (type: "blob") => Blob;
  };
  const html2canvas = (html2canvasMod.default ?? html2canvasMod) as unknown as (
    el: HTMLElement,
    opts?: Record<string, unknown>
  ) => Promise<HTMLCanvasElement>;

  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-99999px";
  container.style.top = "0";
  container.innerHTML = buildReportHtml(report);
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#f1f5f1",
    });
    const pdf = new jsPDF();
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const imgW = pageW;
    const imgH = (canvas.height * imgW) / canvas.width;

    let heightLeft = imgH;
    let position = 0;
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, position, imgW, imgH);
    heightLeft -= pageH;
    while (heightLeft > 0) {
      position -= pageH;
      pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, position, imgW, imgH);
      heightLeft -= pageH;
    }
    const filename =
      report.from === report.to
        ? `delivered-report-${report.from}.pdf`
        : `delivered-report-${report.from}_to_${report.to}.pdf`;
    return { blob: pdf.output("blob"), filename };
  } finally {
    container.remove();
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Builds and downloads the report PDF. */
export async function exportDeliveredReportPdf(report: DeliveredReport): Promise<void> {
  const { blob, filename } = await buildReportPdf(report);
  downloadBlob(blob, filename);
}

/**
 * Shares the PDF via the native share sheet when the device supports file
 * sharing (Android/iOS WhatsApp etc.). Otherwise downloads the PDF and opens
 * a WhatsApp share with the summary text.
 */
export async function shareDeliveredReportPdf(report: DeliveredReport): Promise<"shared" | "fallback"> {
  const { blob, filename } = await buildReportPdf(report);
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  const rangeLabel =
    report.from === report.to
      ? prettyDate(report.from)
      : `${prettyDate(report.from)} — ${prettyDate(report.to)}`;

  if (
    typeof nav.share === "function" &&
    typeof nav.canShare === "function" &&
    nav.canShare({ files: [file] })
  ) {
    try {
      await nav.share({
        files: [file],
        title: "Siliguri Freshmart — Delivered Report",
        text: `Delivered report · ${rangeLabel}`,
      });
      return "shared";
    } catch (e) {
      // User dismissed the share sheet — fall through to no-op.
      if (e instanceof DOMException && e.name === "AbortError") return "shared";
    }
  }

  downloadBlob(blob, filename);
  const s = report.summary;
  const text = [
    "Siliguri Freshmart — Delivered Report",
    rangeLabel,
    `Orders: ${s.totalOrders} (${s.totalItems} items)`,
    `Sales: ${money(s.totalSales)}`,
    `Cash: ${money(s.cashAmount)} (${s.cashOrders} orders)`,
    `UPI: ${money(s.upiAmount)} (${s.upiOrders} orders)`,
    `Prepaid: ${money(s.prepaidAmount)} (${s.prepaidOrders} orders)`,
  ].join("\n");
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  return "fallback";
}
