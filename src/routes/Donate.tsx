import { createSignal, For, Show } from 'solid-js';
import { site } from '../site.config';
import { Btn } from '../components/ui';
import { createOrder, openCheckout, type Order } from '../lib/donate';
import { clamp } from '../lib/env';

export default function Donate() {
  const { currency: cur } = site.donate; const [amt, setAmt] = createSignal(cur.start); const [busy, setBusy] = createSignal(false); const [order, setOrder] = createSignal<Order | null>(null); const [msg, setMsg] = createSignal('');
  const fmt = (n: number) => cur.symbol + n.toLocaleString('en-IN'); const fill = () => clamp((amt() - cur.min) / (cur.max - cur.min));
  const set = (v: number) => { setAmt(v); setOrder(null); setMsg(''); };
  const pay = async () => {
    if (!(amt() >= cur.min && amt() <= cur.max)) { setMsg(`Pick an amount from ${fmt(cur.min)} to ${fmt(cur.max)}.`); return; }
    setBusy(true); setMsg(''); setOrder(null);
    try { const o = await createOrder(amt()); if (o.demo) setOrder(o); else setMsg((await openCheckout(o)) ? 'Payment received. Thank you.' : 'Checkout closed. Nothing was charged.'); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  return <section class="min-h-svh bg-pink text-black">
    <div class="grid lg:grid-cols-[1fr_26rem]">
      <div class="flex min-h-svh flex-col justify-between px-4 pt-24 pb-10 sm:px-8">
        <div><h1 class="display max-w-[11ch]">Keep the lights on</h1><p class="mt-5 max-w-md text-lg leading-relaxed">Only if you want to. Nothing here is locked, and closing this page is fine too.</p></div>
        <form class="mt-12" onSubmit={e => { e.preventDefault(); void pay(); }}>
          <output for="amount" class="amount" style={{ '--w': 60 + fill() * 45 }}>{fmt(amt() || 0)}</output>
          <input id="amount" type="range" class="range range-big mt-2 w-full" aria-label="Amount" min={cur.min} max={cur.max} step={cur.step} value={amt()} onInput={e => set(+e.currentTarget.value)} />
          <div class="mt-6 flex flex-wrap items-end gap-3"><For each={[100, 500, 2077]}>{v => <button type="button" class={['stub', { on: amt() === v }]} aria-pressed={amt() === v ? 'true' : 'false'} onClick={() => set(v)}>{fmt(v)}</button>}</For>
            <label class="block" for="exact"><span class="block text-sm">Exact amount</span><input id="exact" class="field-line w-32" type="number" inputmode="numeric" min={cur.min} max={cur.max} value={amt()} onInput={e => set(Math.floor(+e.currentTarget.value))} /></label>
            <Btn kind="ticket" type="submit" disabled={busy()}>{busy() ? 'Creating test order' : `Try ${fmt(amt() || 0)} in test mode`}</Btn></div>
          <div class="mt-5 min-h-28 max-w-xl" role="status"><Show when={order()} fallback={<p>{msg() || 'Razorpay is in test mode, so this button never charges anyone.'}</p>}>{o => <div class="receipt"><p><b>Test order made. No money moved.</b></p><dl class="mono mt-2 grid grid-cols-[6rem_1fr]"><dt>Order</dt><dd>{o().id}</dd><dt>Amount</dt><dd>{o().amount} paise</dd></dl></div>}</Show></div>
        </form>
      </div>
      <aside class="flex flex-col justify-between gap-10 bg-black px-6 py-24 text-bone sm:px-8"><div><h2 class="text-3xl font-bold">Ko-fi</h2><p class="mt-3 text-bone/85">The real one. Any amount, no account needed.</p><div class="mt-6"><Btn kind="ticket" href={site.links.kofi} external>Open Ko-fi</Btn></div></div>
        <div class="ticket"><img src={site.donate.qr} alt="QR code that opens ko-fi.com/perspective2077" class="block w-full" width="296" height="296" /><p class="mt-3 font-semibold">Scan for Ko-fi</p><p class="text-sm break-words">ko-fi.com/perspective2077</p></div></aside>
    </div>
  </section>;
}
