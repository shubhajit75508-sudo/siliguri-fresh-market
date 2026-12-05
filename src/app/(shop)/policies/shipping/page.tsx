import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shipping & Delivery Policy | Siliguri Freshmart",
  description:
    "Siliguri Freshmart delivery policy: MCQF+GFQ, Siliguri hub, 25 km delivery area, delivery slots, distance-based time and fees, mandatory GPS location.",
  keywords:
    "Siliguri Freshmart shipping, delivery policy, Siliguri home delivery, MCQF+GFQ, Siliguri delivery, Siliguri grocery delivery rules, delivery slots",
  openGraph: {
    title: "Shipping & Delivery Policy | Siliguri Freshmart",
    description:
      "Learn how Siliguri Freshmart delivers across 25 km from MCQF+GFQ, Siliguri: two daily delivery slots, distance-based fees, and mandatory GPS location.",
    url: "https://www.siligurifreshmart.com/policies/shipping",
    siteName: "Siliguri Freshmart",
  },
  alternates: { canonical: "https://www.siligurifreshmart.com/policies/shipping" },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "How does the delivery slot system work?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Your delivery slot is automatically assigned based on your distance from our hub at MCQF+GFQ, Siliguri. If you are 8–16 km away, you are assigned the Morning Slot (order before 11 AM, delivered 11 AM – 1 PM). If you are 16–25 km away, you are assigned the Afternoon Slot (order before 2 PM, delivered 2 PM – 3 PM). If you are within 8 km, no slot is needed — your order is delivered directly within 1–2 hours.",
      },
    },
    {
      "@type": "Question",
      name: "How far does Siliguri Freshmart deliver?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "We deliver within 25 km of our hub at MCQF+GFQ, Siliguri. This covers most of Siliguri city including Sevoke Road, Matigara, Bagdogra, Pradhan Nagar, and surrounding areas.",
      },
    },
    {
      "@type": "Question",
      name: "Is there a delivery fee?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Within 6 km, orders under ₹99 pay ₹59, orders under ₹299 pay ₹40, and ₹299+ are free. From 6–8 km, there is a ₹49 delivery fee unless your order is ₹999 or more. For 8–12 km, there is a ₹79 delivery fee unless your order is ₹1,199 or more. For 12–16 km, the fee is ₹99 unless your order is ₹1,499 or more. For 16–20 km, the fee is ₹200 unless your order is ₹2,999 or more. For 20–25 km, the fee is ₹500 unless your order is ₹4,999 or more.",
      },
    },
    {
      "@type": "Question",
      name: "What is the minimum order for delivery?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Within 6 km, there is no minimum order. For 6–8 km, the free-delivery minimum is ₹999. For 8–12 km, it is ₹1,199. For 12–16 km, it is ₹1,499. For 16–20 km, it is ₹2,999. For 20–25 km, it is ₹4,999. If your order is below the minimum, the delivery fee for that distance applies instead.",
      },
    },
    {
      "@type": "Question",
      name: "What are the delivery slots?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "We have two daily delivery slots, assigned automatically by distance. Morning Slot (8–16 km): order before 11 AM for delivery between 11 AM and 1 PM. Afternoon Slot (16–25 km): order before 2 PM for delivery between 2 PM and 3 PM. Within 8 km, no slot is needed — delivery arrives within 1–2 hours directly.",
      },
    },
    {
      "@type": "Question",
      name: "Why do you need my GPS location?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "GPS location is mandatory to calculate your exact delivery distance, time estimate, and applicable fees. Without it, we cannot verify that your address falls within our 25 km delivery area. If you are struggling to share location, you can always order via WhatsApp at +91 7029908278 or call us at +91 7029908278, +91 96354 80453, or +91 62959 53287.",
      },
    },
    {
      "@type": "Question",
      name: "What if I cannot share my location?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "If your phone cannot detect GPS, you can place your order via WhatsApp or phone call. Our team will help you confirm your address manually. WhatsApp: +91 7029908278. Call: +91 7029908278, +91 96354 80453, or +91 62959 53287.",
      },
    },
    {
      "@type": "Question",
      name: "When are delivery slots available?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Both slots run daily, Monday to Sunday. Morning Slot (8–16 km): order before 11 AM, delivered 11 AM–1 PM. Afternoon Slot (16–25 km): order before 2 PM, delivered 2 PM–3 PM. Within 8 km: no slot needed, direct delivery within 1–2 hours.",
      },
    },
  ],
};

export default function ShippingPolicyPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <main className="min-h-screen bg-background px-4 pb-16 pt-28 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <nav className="mb-6 flex items-center gap-2 text-xs text-muted">
            <a href="/" className="hover:text-foreground">Home</a>
            <span>/</span>
            <span className="font-medium text-foreground">Shipping & Delivery</span>
          </nav>

          <h1 className="mb-3 text-3xl font-bold text-foreground sm:text-4xl">
            Shipping & Delivery Policy
          </h1>
          <p className="mb-10 text-sm text-muted">
            <strong>Effective date:</strong> {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
          </p>

          {/* Hub Card */}
          <div className="mb-8 rounded-2xl bg-card border border-border p-6">
            <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-2">Our Hub</p>
            <p className="text-lg font-bold text-foreground">MCQF+GFQ, Siliguri</p>
            <p className="text-sm text-muted mt-1">All deliveries are dispatched from this location. Delivery times and fees are calculated based on your distance from this hub.</p>
          </div>

          {/* Delivery Slots */}
          <section className="mb-8">
            <h2 className="mb-3 text-xl font-bold text-foreground">Delivery Slots</h2>
            <p className="text-sm text-muted leading-relaxed mb-4">
              We operate <strong>two delivery slots daily</strong>. Your slot is automatically assigned based on your distance from our hub:
            </p>
            <div className="grid gap-4 sm:grid-cols-2 mb-4">
              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-600 mb-2">Morning Slot</p>
                <p className="text-sm font-bold text-foreground">8–16 km from hub</p>
                <p className="text-sm text-blue-700 mt-1">Order before 11 AM → Delivered <strong>11 AM – 1 PM</strong></p>
                <p className="text-xs text-blue-600 mt-2">8–12 km: ₹79 if under ₹1,199 (free at ₹1,199+). 12–16 km: ₹99 if under ₹1,499 (free at ₹1,499+).</p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-600 mb-2">Afternoon Slot</p>
                <p className="text-sm font-bold text-foreground">16–25 km from hub</p>
                <p className="text-sm text-amber-700 mt-1">Order before 2 PM → Delivered <strong>2 PM – 3 PM</strong></p>
                <p className="text-xs text-amber-600 mt-2">16–20 km: ₹200 if under ₹1,999 (free at ₹1,999+). 20–25 km: ₹500 if under ₹2,999 (free at ₹2,999+).</p>
              </div>
            </div>
            <div className="rounded-2xl bg-surface-2 border border-border p-4 text-sm text-muted">
              <p className="font-semibold text-foreground mb-1">Within 8 km? No slot needed.</p>
              <p>Orders within 8 km of MCQF+GFQ, Siliguri are delivered directly within 1–2 hours. No time slot selection required — your order is dispatched as soon as it&apos;s packed.</p>
            </div>
            <p className="text-sm text-muted leading-relaxed mt-4">
              Both slots run daily, Monday to Sunday. Orders placed outside slot cutoff times are automatically assigned to the <strong>next available slot</strong>.
            </p>
          </section>

          {/* Delivery Radius */}
          <section className="mb-8">
            <h2 className="mb-3 text-xl font-bold text-foreground">Delivery Area &amp; Fees</h2>
            <p className="text-sm text-muted leading-relaxed mb-4">
              We currently deliver within <strong>25 km</strong> of our hub at MCQF+GFQ, Siliguri.
              Delivery times and charges depend on your exact distance from the hub.
            </p>
            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border bg-surface-2">
                      <th className="px-5 py-3 text-xs font-bold text-foreground">Distance</th>
                      <th className="px-5 py-3 text-xs font-bold text-foreground">Est. Time</th>
                      <th className="px-5 py-3 text-xs font-bold text-foreground">Min Order</th>
                      <th className="px-5 py-3 text-xs font-bold text-foreground">Fee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    <tr><td className="px-5 py-3 text-sm font-medium">Within 4 km</td><td className="px-5 py-3 text-sm">1–2 hrs</td><td className="px-5 py-3 text-sm">None</td><td className="px-5 py-3 text-sm">Free</td></tr>
                    <tr><td className="px-5 py-3 text-sm font-medium">4–6 km</td><td className="px-5 py-3 text-sm">1–2 hrs</td><td className="px-5 py-3 text-sm">None</td><td className="px-5 py-3 text-sm">Free</td></tr>
                    <tr><td className="px-5 py-3 text-sm font-medium">6–8 km</td><td className="px-5 py-3 text-sm">1–2 hrs</td><td className="px-5 py-3 text-sm">₹999</td><td className="px-5 py-3 text-sm">₹49 (free at ₹999+)</td></tr>
                    <tr><td className="px-5 py-3 text-sm font-medium">8–12 km</td><td className="px-5 py-3 text-sm">11 AM – 1 PM</td><td className="px-5 py-3 text-sm">₹1,199</td><td className="px-5 py-3 text-sm">₹79 (free at ₹1,199+)</td></tr>
                    <tr><td className="px-5 py-3 text-sm font-medium">12–16 km</td><td className="px-5 py-3 text-sm">11 AM – 1 PM</td><td className="px-5 py-3 text-sm">₹1,499</td><td className="px-5 py-3 text-sm">₹99 (free at ₹1,499+)</td></tr>
                    <tr><td className="px-5 py-3 text-sm font-medium">16–20 km</td><td className="px-5 py-3 text-sm">2 PM – 3 PM</td><td className="px-5 py-3 text-sm">₹2,999</td><td className="px-5 py-3 text-sm">₹200 (free at ₹2,999+)</td></tr>
                    <tr><td className="px-5 py-3 text-sm font-medium">20–25 km</td><td className="px-5 py-3 text-sm">2 PM – 3 PM</td><td className="px-5 py-3 text-sm">₹4,999</td><td className="px-5 py-3 text-sm">₹500 (free at ₹4,999+)</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-xs text-muted mt-3 leading-relaxed">
              <strong>Within 6 km:</strong> Orders under ₹99 have a ₹59 delivery charge. Orders ₹99–₹298 have a ₹40 charge. Orders ₹299+ are free.
              <br /><strong>6–8 km:</strong> ₹49 delivery charge below ₹999; free at ₹999+.
            </p>
          </section>

          {/* Mandatory GPS */}
          <section className="mb-8">
            <h2 className="mb-3 text-xl font-bold text-foreground">Why GPS Location is Required</h2>
            <p className="text-sm text-muted leading-relaxed mb-4">
              When you place an order on our website or app, we ask you to share your GPS location. This is <strong>mandatory</strong> — your order cannot proceed without it.
            </p>
            <p className="text-sm text-muted leading-relaxed mb-4">
              This is necessary so we can calculate your exact distance from our hub, determine the correct delivery time, and check whether your area falls within our 25 km delivery zone.
            </p>
            <p className="text-sm text-muted leading-relaxed mb-4">
              If your phone or browser is having trouble detecting location, you can:
            </p>
            <ul className="text-sm text-muted leading-relaxed mb-4 ml-5 space-y-2 list-disc">
              <li>Check that <strong>Location Services</strong> is enabled on your phone</li>
              <li>Check that your <strong>browser has location permission</strong></li>
              <li>Enable <strong>high-accuracy GPS</strong> in your phone settings</li>
              <li>Call or WhatsApp us — we will help you place the order manually</li>
            </ul>
            <div className="rounded-2xl bg-blue-50 border border-blue-200 p-5 text-sm text-blue-800">
              <p className="font-bold mb-2">Need help? Contact us:</p>
              <p className="flex items-center gap-2">WhatsApp: <a href="https://wa.me/917029908278" className="font-bold text-[#25D366] hover:underline">+91 7029908278</a></p>
              <p className="flex items-center gap-2 mt-1">Call: <a href="tel:+917029908278" className="font-bold text-foreground hover:text-[#2D7D3A]">+91 7029908278</a></p>
              <p className="flex items-center gap-2 mt-1">Call: <a href="tel:+919635480453" className="font-bold text-foreground hover:text-[#2D7D3A]">+91 96354 80453</a></p>
              <p className="flex items-center gap-2 mt-1">Call: <a href="tel:+916295953287" className="font-bold text-foreground hover:text-[#2D7D3A]">+91 62959 53287</a></p>
            </div>
          </section>

          {/* How it works */}
          <section className="mb-8">
            <h2 className="mb-3 text-xl font-bold text-foreground">How Delivery Works</h2>
            <div className="space-y-4">
              {[
                { step: 1, title: "Browse & Add to Cart", text: "Add fresh fish, chicken, or groceries to your cart." },
                { step: 2, title: "Pin Your Location", text: "Tap 'Detect Location' on the checkout page. Your GPS is used to calculate delivery distance, time, and fees." },
                { step: 3, title: "Choose Delivery Slot", text: "Pick Morning (11 AM–1 PM) or Afternoon (2 PM–3 PM) delivery window." },
                { step: 4, title: "Choose Payment", text: "Pay via UPI or Cash on Delivery. No hidden charges — what you see is what you pay." },
                { step: 5, title: "Fresh Delivery", text: "Your order is hand-packed and delivered to your door within your chosen time slot." },
              ].map(({ step, title, text }) => (
                <div key={step} className="flex gap-4">
                  <div className="flex-shrink-0 w-9 h-9 rounded-full bg-[#2D7D3A] text-white flex items-center justify-center text-sm font-bold">
                    {step}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">{title}</h3>
                    <p className="text-xs text-muted mt-0.5 leading-relaxed">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* COD */}
          <section className="mb-8">
            <h2 className="mb-3 text-xl font-bold text-foreground">Cash on Delivery</h2>
            <p className="text-sm text-muted leading-relaxed">
              All orders can be paid via <strong>Cash on Delivery (COD)</strong> or <strong>UPI (GPay, PhonePe, Paytm)</strong>.
              COD is our default recommended option. If your total seems low for the distance, a delivery fee may apply.
            </p>
          </section>

          {/* Delivery Hours */}
          <section className="mb-8">
            <h2 className="mb-3 text-xl font-bold text-foreground">Delivery Hours</h2>
            <p className="text-sm text-muted leading-relaxed">
              We deliver daily from <strong>11:00 AM to 3:00 PM</strong>. Two delivery slots run every day:
              Morning (11 AM–1 PM) and Afternoon (2 PM–3 PM). Order cutoff times are 11 AM and 2 PM respectively.
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
