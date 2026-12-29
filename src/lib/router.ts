import { createSignal, flush } from 'solid-js';
import type { RouteName, TransitionStyle } from './types';
import { reducedMotion, store } from './env';
import { site } from '../site.config';
import { playTransition } from '../scenes/transitions';

const names: RouteName[] = ['me', 'more-me', 'donate', 'contact', '404'];
/** `#donate` → donate, empty → me, anything unknown → the wall. */
const read = (): RouteName => { const h = location.hash.slice(1); return !h ? 'me' : names.includes(h as RouteName) ? (h as RouteName) : '404'; };

const [route, setRoute] = createSignal<RouteName>(read());
export { route };
export type TransitionChoice = TransitionStyle | 'mix';
const saved = store.get('transition') as TransitionChoice | null;
const [transitionChoice, setChoice] = createSignal<TransitionChoice>(saved ?? 'mix');
export { transitionChoice };
export const chooseTransition = (c: TransitionChoice) => { setChoice(c); store.set('transition', c); };

export const href = (n: RouteName) => '#' + n;
export const go = (n: RouteName) => { if (read() !== n) location.hash = n; };

let shown = read(), busy = false;
async function change() {
  if (busy || read() === shown) return;
  busy = true;
  const from = shown;
  const swap = () => { shown = read(); setRoute(shown); flush(); scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('main')?.focus({ preventScroll: true }); };
  if (reducedMotion()) swap();
  else {
    const c = transitionChoice(); const to = read();
    await playTransition(c === 'mix' ? site.transitions[to] : c, from, to, swap);
  }
  busy = false;
  if (read() !== shown) void change();
}
/** Runs a change that stays on the same page behind that page's transition. Ignored while another one is playing. */
export async function flip(swap: () => void) {
  if (busy) return;
  busy = true;
  const act = () => { swap(); flush(); };
  if (reducedMotion()) act();
  else { const c = transitionChoice(); await playTransition(c === 'mix' ? site.transitions[shown] : c, shown, shown, act); }
  busy = false;
  if (read() !== shown) void change();
}
addEventListener('hashchange', () => void change());
