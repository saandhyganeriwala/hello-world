import type { Metadata } from "next";
import CheckoutForm from "@/components/CheckoutForm";
export const metadata: Metadata = { title: "Checkout — developer edition", robots: { index: false } };
export default function Page() {
  return (
    <div className="wrap" style={{ paddingTop: 48, display: "grid", gap: 24, maxWidth: 760 }}>
      <header style={{ display: "grid", gap: 10 }}><p className="eyebrow">Developer edition</p><h1 className="h2">Checkout</h1><p className="muted">Only buyers identify themselves. We store your email, entity name and order reference — never anything typed into the tools. Card details go directly to the payment provider.</p></header>
      <CheckoutForm />
    </div>
  );
}
