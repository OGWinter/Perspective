import { createSignal, onSettled, Show } from 'solid-js';
import { Btn } from '../components/ui';
import { mountAndroid, type AndroidScene } from './android';
import { coarse } from '../lib/env';
import { site } from '../site.config';

export function FirstAndroid() {
  let c!: HTMLCanvasElement, box!: HTMLElement, scene: AndroidScene | undefined, gone = false, sparks = 0; const [load, setLoad] = createSignal(0); const [fail, setFail] = createSignal(''); const [count, setCount] = createSignal(0);
  onSettled(() => {
    // The model waits until the section is close.
    const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); mountAndroid(c, site.prototype1.android, setLoad, () => setCount(++sparks)).then(s => { if (gone) s.destroy(); else scene = s; }, (e: Error) => setFail(e.message)); }, { rootMargin: '900px' });
    io.observe(box); return () => { gone = true; io.disconnect(); scene?.destroy(); };
  });
  const keys = (e: KeyboardEvent) => { const m: Record<string, [number, number]> = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }; const d = m[e.key]; if (d) { e.preventDefault(); scene?.nudge(...d); } };
  return <section ref={e => { box = e; }} class="construct relative overflow-hidden bg-blue text-white">
    <canvas ref={e => { c = e; }} tabindex="0" role="img" aria-label="3D android bust, head bowed, with a glowing brain under glass. Drag or use the arrow keys to turn it." class="construct-canvas" onKeyDown={keys} />
    <Show when={load() < 1 || fail()}><div class="construct-load"><Show when={!fail()} fallback={<p>{fail()}. Everything else on the page still works.</p>}><p class="mono">Loading the model, {Math.round(load() * 100)}%</p><div class="mt-2 h-2 bg-black"><div class="h-full bg-lime" style={{ width: `${load() * 100}%` }} /></div></Show></div></Show>
    <div class="construct-text">
      <h2 class="display">One thought per second</h2>
      <p class="mt-5 max-w-md text-lg leading-relaxed">It sits still and does not look at you. Behind the glass, one of 640 neurons fires every second. The signal runs until it fades, or leaves through the wires to the ring.</p>
      <p class="mt-6 flex items-baseline gap-3"><b class="thoughts">{count()}</b> since you got here</p>
      <div class="mt-6 flex flex-wrap items-center gap-5"><Btn kind="block" onPress={() => { for (let i = 0; i < 4; i++) setTimeout(() => scene?.fire(), i * 110); }}>Give it an idea</Btn><span>{coarse() ? 'Swipe sideways to look around' : 'Drag to look around'}</span></div>
    </div>
  </section>;
}
