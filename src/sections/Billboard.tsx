import { createSignal, For, onSettled } from 'solid-js';
import { mountBillboard, type BillboardScene, type Poster } from '../scenes/billboard';

const posters: (Poster & { tab: string; text: string })[] = [
  { tab: 'Perspective', bg: '#EDEEE8', ink: '#000000', accent: '#1B2BFF', big: 'Stand somewhere else and look again.', art: 'eye', text: 'The first half of the name. Most ideas have more than one side, and the first one you see is only the one that was facing you.' },
  { tab: '2077', bg: '#000000', ink: '#FCEE0A', accent: '#FF1F2D', big: 'A year nobody can tell you that you got wrong.', art: 'year', text: 'The second half. It comes from Cyberpunk 2077: too much neon, bad weather, and people trying to stay themselves in a machine that would rather they did not.' },
  { tab: 'Me', bg: '#FF4B14', ink: '#000000', accent: '#EDEEE8', big: 'Four outlines. They do not agree.', art: 'self', text: 'I collect soundtracks, films and games that feel like being somewhere else for an hour. This site is where I put them.' },
];
export function Billboard() {
  let c!: HTMLCanvasElement, scene: BillboardScene | undefined; const [i, setI] = createSignal(0);
  onSettled(() => { scene = mountBillboard(c, posters); return () => scene?.destroy(); });
  const show = (k: number) => { setI(k); scene?.show(k); };
  return <section class="bg-black text-bone" aria-label="About">
    <canvas ref={e => { c = e; }} class="block h-[74svh] min-h-[440px] w-full" role="img" aria-label={posters[i()].big} onClick={() => show((i() + 1) % 3)} />
    <div class="grid md:grid-cols-[auto_1fr]"><div class="grid grid-cols-3 md:w-[34rem]" role="group" aria-label="Turn the billboard"><For each={posters}>{(p, k) => <button type="button" class={['side', { on: i() === k() }]} aria-pressed={i() === k() ? 'true' : 'false'} onClick={() => show(k())}>{p.tab}</button>}</For></div>
      <p class="max-w-3xl px-4 py-7 text-lg leading-relaxed sm:px-8 md:min-h-36" aria-live="polite">{posters[i()].text}</p></div>
  </section>;
}
