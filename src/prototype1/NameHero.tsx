import { createSignal, onSettled } from 'solid-js';
import { Btn, Clock, FakeIp } from '../components/ui';
import { mountName, plates, type NameScene } from './nameplate';

export function NameHero() {
  let v!: SVGSVGElement, scene: NameScene | undefined; const [pal, setPal] = createSignal(0);
  onSettled(() => { scene = mountName(v); return () => scene?.destroy(); });
  return <section class="name-hero flex h-svh min-h-[560px] flex-col bg-black text-bone">
    <h1 class="sr-only">Perspective2077</h1>
    <svg ref={e => { v = e; }} class="block min-h-0 w-full grow" preserveAspectRatio="none" aria-hidden="true" />
    <div class="hero-foot"><p>Look at one part long enough and the rest gets out of the way.</p><Btn kind="block" onPress={() => { const n = (pal() + 1) % plates.length; setPal(n); scene?.colours(n); }}>Change colours</Btn><p class="mono ml-auto hidden gap-6 lg:flex"><FakeIp /><Clock /></p></div>
  </section>;
}
