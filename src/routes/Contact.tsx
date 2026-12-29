import { createSignal, For, Show } from 'solid-js';
import { site } from '../site.config';
import { Barcode, Btn, icons } from '../components/ui';
import { store } from '../lib/env';

type Key = 'name' | 'email' | 'subject' | 'message';
const fields: { id: Key; label: string; type?: string; max: number; auto?: string }[] = [{ id: 'name', label: 'Name', max: 80, auto: 'name' }, { id: 'email', label: 'Email', type: 'email', max: 120, auto: 'email' }, { id: 'subject', label: 'Subject', max: 120 }, { id: 'message', label: 'Message', max: 2000 }];
const blank = (): Record<Key, string> => ({ name: '', email: '', subject: '', message: '' });
const draft = (): Record<Key, string> => { try { return { ...blank(), ...JSON.parse(store.get('draft') ?? '{}') }; } catch { return blank(); } };
const check = (v: Record<Key, string>) => { const e: Partial<Record<Key, string>> = {}; if (!v.name.trim()) e.name = 'Add a name so I know who to answer.'; if (!/^\S+@\S+\.\S{2,}$/.test(v.email.trim())) e.email = 'That email looks incomplete.'; if (!v.subject.trim()) e.subject = 'Give it a subject.'; if (v.message.trim().length < 10) e.message = 'Write at least 10 characters.'; return e; };

export default function Contact() {
  const [v, setV] = createSignal(draft()); const [err, setErr] = createSignal<Partial<Record<Key, string>>>({}); const [state, setState] = createSignal<'idle' | 'sending' | 'sent' | 'demo' | 'error'>('idle'); const [copied, setCopied] = createSignal('');
  let trap!: HTMLInputElement; const opened = Date.now(); const demo = site.contact.web3formsKey.startsWith('YOUR_');
  const put = (k: Key, s: string) => { const nv = { ...v(), [k]: s }; setV(nv); store.set('draft', JSON.stringify(nv)); if (err()[k]) setErr(check(nv)); if (state() !== 'sending') setState('idle'); };
  const send = async () => {
    const e = check(v()); setErr(e); const first = fields.find(f => e[f.id]); if (first) { document.getElementById(first.id)?.focus(); return; }
    // Bots fill the hidden box or submit instantly. They get the success message and nothing is sent.
    if (trap.checked || Date.now() - opened < 2000) { setState('sent'); return; }
    setState('sending');
    if (demo) { await new Promise(r => setTimeout(r, 1100)); setState('demo'); return; }
    try { const r = await fetch(site.contact.endpoint, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ access_key: site.contact.web3formsKey, from_name: site.name, botcheck: '', ...v() }) }); if (!r.ok) throw new Error(); setState('sent'); setV(blank()); store.set('draft', '{}'); } catch { setState('error'); }
  };
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); setCopied('Copied'); } catch { setCopied('Select the ID to copy it'); } setTimeout(() => setCopied(''), 2200); };
  const code = () => (v().message.trim() || 'WRITE SOMETHING').slice(-18);
  return <section class="min-h-svh bg-bone text-black"><div class="contact">
    <div class="bg-blue px-4 pt-24 pb-10 text-white sm:px-8"><h1 class="display max-w-[8ch]">Send a signal</h1><p class="mt-5 max-w-sm text-lg leading-relaxed">Questions, songs I should hear, a game I missed. All good.</p>
      <ul class="mt-10 grid gap-1"><For each={[{ k: 'github' as const, name: 'GitHub', ...site.links.github }, { k: 'discord' as const, name: 'Discord', ...site.links.discord }]}>{l => <li><a class="link-row" href={l.url} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" class="size-8 shrink-0" aria-hidden="true"><path fill="currentColor" d={icons[l.k]} /></svg><span><b>{l.name}</b><small>{l.label}</small></span></a></li>}</For></ul>
      <p class="mt-6">Discord ID</p><p class="mono mt-1 flex flex-wrap items-center gap-3 text-base"><span class="select-all">{site.links.discord.id}</span><button type="button" class="copy" onClick={() => void copy(site.links.discord.id)}>{copied() || 'Copy'}</button></p></div>
    <form class="flex flex-col px-4 pt-14 pb-14 sm:px-10 lg:pt-28" novalidate onSubmit={e => { e.preventDefault(); void send(); }}>
      <div class="grid gap-x-8 gap-y-6 sm:grid-cols-2"><For each={fields}>{f => <div class={f.id === 'name' || f.id === 'email' ? '' : 'sm:col-span-2'}><label for={f.id} class="font-semibold">{f.label}</label>
        {f.id === 'message' ? <textarea id={f.id} class="field" rows="6" maxlength={f.max} value={v()[f.id]} aria-invalid={err()[f.id] ? 'true' : undefined} aria-describedby={`${f.id}-e`} onInput={e => put(f.id, e.currentTarget.value)} /> : <input id={f.id} class="field" type={f.type ?? 'text'} autocomplete={f.auto ?? 'off'} maxlength={f.max} value={v()[f.id]} aria-invalid={err()[f.id] ? 'true' : undefined} aria-describedby={`${f.id}-e`} onInput={e => put(f.id, e.currentTarget.value)} />}
        <p id={`${f.id}-e`} class="min-h-6 text-sm font-medium text-[#b3000e]">{err()[f.id] ?? ''}</p></div>}</For></div>
      <input ref={e => { trap = e; }} type="checkbox" name="botcheck" class="hidden" tabindex="-1" aria-hidden="true" autocomplete="off" />
      <div class="mt-2"><Barcode text={code()} class="h-20 w-full" /><p class="mt-2 text-sm">The end of your message as a barcode. It scans.</p></div>
      <div class="mt-7 flex flex-wrap items-center gap-6"><Btn kind="bracket" type="submit" disabled={state() === 'sending'}>{state() === 'sending' ? 'Sending' : 'Send message'}</Btn>
        <p class="max-w-md grow font-medium" role="status"><Show when={state() === 'demo'}>The form works, but it is in demo mode: nothing was sent. Reach me on Discord for now.</Show><Show when={state() === 'sent'}>Message sent. Thank you.</Show><Show when={state() === 'error'}>It did not send. Your text is still here, so try again in a minute.</Show><Show when={state() === 'idle' && demo}>Demo mode until a Web3Forms key is added.</Show></p></div>
    </form></div></section>;
}
