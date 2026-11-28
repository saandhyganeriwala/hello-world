import type { Metadata } from "next";
import AccountClient from "@/components/AccountClient";
export const metadata: Metadata = { title: "Order recovery", robots: { index: false } };
export default function Page() {
  return (
    <div className="wrap" style={{ paddingTop: 48, display: "grid", gap: 20, maxWidth: 760 }}>
      <h1 className="h2">Order recovery</h1>
      <p className="muted">No passwords. Enter the email you bought with and we'll send a link that shows your orders and fresh download links.</p>
      <AccountClient />
    </div>
  );
}
