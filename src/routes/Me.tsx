import { createSignal, For, onSettled, Show } from 'solid-js';
import { Btn, Clock, FakeIp } from '../components/ui';
import { mountName, plates, type NameScene } from '../scenes/nameplate';
import { mountBillboard, type BillboardScene, type Poster } from '../scenes/billboard';
import { mountAndroid, type AndroidScene } from '../scenes/android';
import { coarse } from '../lib/env';
import { href } from '../lib/router';
import { site } from '../site.config';

function Hero() {
  let v!: SVGSVGElement, scene: NameScene | undefined; const [pal, setPal] = createSignal(0);
  onSettled(() => { scene = mountName(v); return () => scene?.destroy(); });
  return <section class="flex h-svh min-h-[560px] flex-col bg-black text-bone">
    <h1 class="sr-only">Perspective2077</h1>
    <svg ref={e => { v = e; }} class="block min-h-0 w-full grow" preserveAspectRatio="none" aria-hidden="true" />
    <div class="hero-foot"><p>Look at one part long enough and the rest gets out of the way.</p><Btn kind="block" onPress={() => { const n = (pal() + 1) % plates.length; setPal(n); scene?.colours(n); }}>Change colours</Btn><p class="mono ml-auto hidden gap-6 lg:flex"><FakeIp /><Clock /></p></div>
  </section>;
}

const posters: (Poster & { tab: string; text: string })[] = [
  { tab: 'Perspective', bg: '#EDEEE8', ink: '#000000', accent: '#1B2BFF', big: 'Stand somewhere else and look again.', art: 'eye', text: 'The first half of the name. Most ideas have more than one side, and the first one you see is only the one that was facing you.' },
  { tab: '2077', bg: '#000000', ink: '#FCEE0A', accent: '#FF1F2D', big: 'A year nobody can tell you that you got wrong.', art: 'year', text: 'The second half. It comes from Cyberpunk 2077: too much neon, bad weather, and people trying to stay themselves in a machine that would rather they did not.' },
  { tab: 'Me', bg: '#FF4B14', ink: '#000000', accent: '#EDEEE8', big: 'Four outlines. They do not agree.', art: 'self', text: 'I collect soundtracks, films and games that feel like being somewhere else for an hour. This site is where I put them.' },
];
function Billboard() {
  let c!: HTMLCanvasElement, scene: BillboardScene | undefined; const [i, setI] = createSignal(0);
  onSettled(() => { scene = mountBillboard(c, posters); return () => scene?.destroy(); });
  const show = (k: number) => { setI(k); scene?.show(k); };
  return <section class="bg-black text-bone" aria-label="About">
    <canvas ref={e => { c = e; }} class="block h-[74svh] min-h-[440px] w-full" role="img" aria-label={posters[i()].big} onClick={() => show((i() + 1) % 3)} />
    <div class="grid md:grid-cols-[auto_1fr]"><div class="grid grid-cols-3 md:w-[34rem]" role="group" aria-label="Turn the billboard"><For each={posters}>{(p, k) => <button type="button" class={['side', { on: i() === k() }]} aria-pressed={i() === k() ? 'true' : 'false'} onClick={() => show(k())}>{p.tab}</button>}</For></div>
      <p class="max-w-3xl px-4 py-7 text-lg leading-relaxed sm:px-8 md:min-h-36" aria-live="polite">{posters[i()].text}</p></div>
  </section>;
}

function Android() {
  let c!: HTMLCanvasElement, box!: HTMLElement, scene: AndroidScene | undefined, gone = false, sparks = 0; const [load, setLoad] = createSignal(0); const [fail, setFail] = createSignal(''); const [count, setCount] = createSignal(0);
  onSettled(() => {
    // The model waits until the section is close.
    const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); mountAndroid(c, site.android, setLoad, () => setCount(++sparks)).then(s => { if (gone) s.destroy(); else scene = s; }, (e: Error) => setFail(e.message)); }, { rootMargin: '900px' });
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
export default function Me() {
  return <><Hero /><Billboard /><Android /><section class="bg-lime text-black"><a class="onward" href={href('more-me')}><span>More me</span><small>Music, movies, games</small></a></section></>;
}
