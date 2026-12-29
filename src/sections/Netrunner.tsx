import { createSignal, onSettled, Show } from 'solid-js';
import { Btn } from '../components/ui';
import { mountNetrunner, type NetrunnerScene } from '../scenes/netrunner';
import { coarse } from '../lib/env';
import { site } from '../site.config';

export function Netrunner() {
  let c!: HTMLCanvasElement, box!: HTMLElement, scene: NetrunnerScene | undefined, gone = false, sent = 0; const leave = new AbortController(), failed = (e: Error) => { if (!gone) setFail(/^(WebGL|The 3D|The browser)/.test(e.message) ? e.message : 'The portrait could not start'); }; const [load, setLoad] = createSignal(0); const [fail, setFail] = createSignal(''); const [count, setCount] = createSignal(0);
  onSettled(() => {
    // The model waits until the section is close.
    const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); mountNetrunner(c, site.netrunner, setLoad, () => setCount(++sent), failed, leave.signal).then(s => { if (gone) s.destroy(); else scene = s; }, failed); }, { rootMargin: '600px' });
    io.observe(box); return () => { gone = true; leave.abort(); io.disconnect(); scene?.destroy(); };
  });
  const keys = (e: KeyboardEvent) => { const m: Record<string, [number, number]> = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }; const d = m[e.key]; if (d) { e.preventDefault(); scene?.nudge(...d); } };
  return <section ref={e => { box = e; }} class="construct relative overflow-hidden text-white">
    <canvas ref={e => { c = e; }} tabindex="0" role="img" aria-label="3D portrait of a netrunner: a woman in her forties with silver hair tied in a knot, a dark work visor over her eyes and a quilted jacket. Hoses run from a rack behind her back into the dark. Drag or use the arrow keys to turn her." class={['construct-canvas', { hidden: !!fail() }]} onKeyDown={keys} />
    <Show when={load() < 1 || fail()}><div class="construct-load"><Show when={!fail()} fallback={<p>{fail()}. Everything else on the page still works.</p>}><p class="mono">Loading the model, {Math.round(load() * 100)}%</p><div class="mt-2 h-2 bg-black"><div class="h-full bg-lime" style={{ width: `${load() * 100}%` }} /></div></Show></div></Show>
    <div class="construct-text">
      <h2 class="display">Still connected</h2>
      <p class="mt-5 max-w-md text-lg leading-relaxed">She sees the network. You see her. Every second one packet leaves through the thin lines behind her.</p>
      <p class="mt-6 flex items-baseline gap-3"><b class="thoughts">{count()}</b> packets out since you got here</p>
      <div class="mt-6 flex flex-wrap items-center gap-5"><Btn kind="block" onPress={() => { for (let i = 0; i < 3; i++) setTimeout(() => scene?.fire(), i * 160); }}>Send three more</Btn><span>{coarse() ? 'Swipe sideways to look around' : 'Drag to look around'}</span></div>
    </div>
  </section>;
}
