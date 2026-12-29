import { createSignal, onSettled, Show } from 'solid-js';
import { Btn } from '../components/ui';
import { mountWall, type Dir, type WallScene } from '../scenes/wall';
import { playDeath } from '../scenes/death';
import { startWallSound, type WallSound } from '../lib/wallSound';
import { pause } from '../lib/audio';
import { coarse, reducedMotion, store } from '../lib/env';
import { go } from '../lib/router';

const KEYS: Record<string, Dir> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' };
const PAD: [Dir, string, string][] = [['up', 'Walk forward', 'M12 5l8 12H4z'], ['left', 'Walk left', 'M5 12l12-8v16z'], ['down', 'Walk back', 'M12 19L4 7h16z'], ['right', 'Walk right', 'M19 12L7 20V4z']];
export default function NotFound() {
  let c!: HTMLCanvasElement, layer!: HTMLCanvasElement, scene: WallScene | undefined, sound: WallSound | undefined, stop: (() => void) | undefined; const [state, setState] = createSignal<'wall' | 'dying' | 'dead'>('wall'); const [moved, setMoved] = createSignal(false); const [broken, setBroken] = createSignal(false); const [mute, setMute] = createSignal(store.get('wall-mute') === '1'); let now: 'wall' | 'dying' | 'dead' = 'wall';
  const to = (s: 'wall' | 'dying' | 'dead') => { now = s; setState(s); scene?.rest(s === 'dead'); };
  const listen = () => { sound?.stop(); sound = startWallSound(); if (mute()) sound.mute(true); };
  const cross = () => { to('dying'); sound?.crash(); if (reducedMotion()) { to('dead'); return; } stop = playDeath(layer, () => { stop = undefined; to('dead'); }); };
  onSettled(() => {
    pause(); listen(); try { scene = mountWall(c, { near: v => sound?.near(v), step: r => sound?.step(r), burst: (v, p) => sound?.burst(v, p), swell: (v, p) => sound?.swell(v, p), moved: () => setMoved(true), cross, lost: () => setBroken(true) }); } catch { setBroken(true); }
    const key = (e: KeyboardEvent) => { const d = KEYS[e.code]; if (!d) return; if (e.type === 'keyup') { scene?.walk(d, false); return; } if (now !== 'wall' || e.ctrlKey || e.metaKey || e.altKey || document.documentElement.classList.contains('menu-open')) return; if (d !== 'run') e.preventDefault(); scene?.walk(d, true); }; const drop = () => { for (const d of Object.values(KEYS)) scene?.walk(d, false); };
    addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', drop); return () => { removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', drop); stop?.(); scene?.destroy(); sound?.stop(); };
  });
  const again = () => { scene?.reset(); listen(); setMoved(false); to('wall'); };
  return <section class={['wall relative h-svh min-h-[480px] overflow-hidden bg-black text-white', state()]}>
    <h1 class="sr-only">You cannot go past this</h1>
    <canvas ref={e => { c = e; }} class="absolute inset-0 size-full" role="img" aria-label={`You stand on a wet floor in front of a dark wall of broken red blocks that has no top and no ends. ${coarse() ? 'Hold the arrow buttons to walk, drag to look around.' : 'Walk with W, A, S and D, turn with the mouse.'}`} />
    <Show when={broken()}><div class="grave"><p class="display">The wall is dark</p><p class="mt-4 max-w-md text-lg">This page needs WebGL 2, and this browser is not giving it any. Nothing else on the site is affected.</p><div class="mt-8"><Btn kind="static" onPress={() => go('me')}>Go home</Btn></div></div></Show>
    <Show when={state() === 'wall' && !broken()}><p class={['wasd', { gone: moved() }]}><span>{coarse() ? 'Hold an arrow to walk, drag to look' : <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk, mouse to look</>}</span></p>
      <button type="button" class="wall-mute" onClick={() => { const m = !mute(); setMute(m); sound?.mute(m); store.set('wall-mute', m ? '1' : '0'); }}>{mute() ? 'Sound off' : 'Sound on'}</button>
      <Show when={coarse()}><div class="pad">{PAD.map(([d, label, path]) => <button type="button" class={`pad-${d}`} aria-label={label} onPointerDown={() => scene?.walk(d, true)} onPointerUp={() => scene?.walk(d, false)} onPointerLeave={() => scene?.walk(d, false)} onPointerCancel={() => scene?.walk(d, false)}><svg viewBox="0 0 24 24" class="size-7" aria-hidden="true"><path fill="currentColor" d={path} /></svg></button>)}</div></Show></Show>
    <canvas ref={e => { layer = e; }} class="pointer-events-none fixed inset-0 z-[60] size-full" aria-hidden="true" />
    <Show when={state() === 'dying'}><button type="button" class="skip" onClick={() => stop?.()}>Skip</button></Show>
    <Show when={state() === 'dead'}><div class="grave" role="alert"><p class="display">You went past it</p><p class="mt-4 max-w-md text-lg">Signal lost at {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Your browser is fine. That was the page, not you.</p><div class="mt-8 flex flex-wrap gap-3"><Btn kind="static" onPress={() => go('me')}>Wake up</Btn><Btn kind="hairline" onPress={again}>Walk in again</Btn></div></div></Show>
  </section>;
}
