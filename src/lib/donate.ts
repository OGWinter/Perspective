import { site } from '../site.config';
export interface Order { id: string; amount: number; currency: string; demo: boolean }
interface RazorpayCtor { new (o: Record<string, unknown>): { open(): void; on(e: string, f: () => void): void } }

/** Asks YOUR server for an order. The key secret lives there, never here. Amounts are in paise. */
export async function createOrder(rupees: number): Promise<Order> {
  const { orderEndpoint, currency } = site.donate; const amount = Math.round(rupees * 100);
  if (!orderEndpoint) { await new Promise(r => setTimeout(r, 900)); return { id: 'order_demo_' + Math.random().toString(36).slice(2, 10), amount, currency: currency.code, demo: true }; }
  const r = await fetch(orderEndpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ amount, currency: currency.code }) });
  if (!r.ok) throw new Error('The payment server did not answer. Try again, or use Ko-fi.');
  return { ...(await r.json() as Omit<Order, 'demo'>), demo: false };
}
/** Opens Razorpay's own checkout window. Card details are typed there, so this site never sees them. */
export async function openCheckout(o: Order): Promise<boolean> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (!w.Razorpay) await new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = () => ok(); s.onerror = () => no(new Error('Razorpay could not load. Try again, or use Ko-fi.')); document.head.append(s); });
  return new Promise(res => new w.Razorpay!({ key: site.donate.razorpayKeyId, order_id: o.id, amount: o.amount, currency: o.currency, name: site.name, theme: { color: '#FF2E88' }, handler: () => res(true), modal: { ondismiss: () => res(false) } }).open());
}
