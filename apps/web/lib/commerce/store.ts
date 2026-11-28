/**
 * Minimal durable store for orders/entitlements (JSON file with atomic rename). Holds ONLY purchaser email, order and
 * payment ids, amounts, status and timestamps — never any tool inputs. Swap for a database in production by
 * implementing the same interface (see docs/deployment.md).
 */
import fs from "node:fs";
import path from "node:path";

export type OrderStatus = "created" | "paid" | "failed" | "refunded";
export interface Order {
  orderId: string; email: string; entity: string; gstin: string | null;
  amountPaise: number; currency: "INR"; status: OrderStatus; paymentId: string | null;
  createdAt: string; paidAt: string | null; refundedAt: string | null; mode: string;
}
export interface Data { orders: Record<string, Order>; processedEvents: Record<string, string> }

export class Store {
  private file: string;
  constructor(dir: string) { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); this.file = path.join(dir, "commerce.json"); }
  read(): Data {
    try { return JSON.parse(fs.readFileSync(this.file, "utf8")) as Data; } catch { return { orders: {}, processedEvents: {} }; }
  }
  private write(d: Data) {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(d, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  /** Read-modify-write. Single-process; for multiple instances use a database with transactions. */
  update<T>(fn: (d: Data) => T): T { const d = this.read(); const r = fn(d); this.write(d); return r; }
  getOrder(id: string): Order | null { return this.read().orders[id] ?? null; }
  ordersByEmail(email: string): Order[] { const e = email.trim().toLowerCase(); return Object.values(this.read().orders).filter((o) => o.email === e); }
}
