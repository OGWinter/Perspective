import { createEffect, createSignal, For, Show } from 'solid-js';
import { routes } from '../content/routes';
import { site } from '../site.config';
import { decode } from '../lib/decode';
import { reducedMotion } from '../lib/env';
import { href, route } from '../lib/router';
import { version } from '../lib/version';
import { tracks } from '../content/music';
import { movies } from '../content/movies';
import { games } from '../content/games';
import { Radio } from './Radio';

/** Real facts about each page, typed out as if the site were opening itself. */
const code: Record<string, string> = {
  me: `open /me  load watcher.glb netrunner.glb  via ${site.transitions.me}`,
  'more-me': `open /more-me  tapes ${tracks.length}  films ${movies.length}  games ${games.length}  via ${site.transitions['more-me']}`,
  donate: `open /donate  mode test  via ${site.transitions.donate}`,
  contact: `open /contact  fields 4  via ${site.transitions.contact}`,
};
/** The first prototype has no name in the corner and its own words for the home page. */
const first = { note: 'The name, a billboard, an android thinking', code: `open /me  load android.glb  via ${site.transitions.me}` };
export function Nav() {
  const [open, setOpen] = createSignal(false); let btn!: HTMLButtonElement, panel!: HTMLDivElement; const lines: HTMLElement[] = [];
  createEffect(open, o => {
    document.documentElement.classList.toggle('menu-open', o); document.getElementById('main')?.toggleAttribute('inert', o); if (!o) return;
    const stops = lines.map((l, i) => decode(l, i === 0 && version() === 1 ? first.code : code[routes[i].name], 240 + i * 70, 620)); panel.querySelector('a')?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      const items = [...panel.querySelectorAll('a')], at = items.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === 'Escape') { setOpen(false); btn.focus(); } if (e.key === 'ArrowDown') { e.preventDefault(); items[(at + 1) % items.length].focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); items[(at - 1 + items.length) % items.length].focus(); }
    };
    addEventListener('keydown', key); return () => { stops.forEach(s => s()); removeEventListener('keydown', key); };
  });
  return <header class="fixed inset-x-0 top-0 z-50 flex items-start justify-between gap-2 p-3 sm:p-4 pointer-events-none">
    <Show when={route() !== '404' && version() === 2} fallback={<span />}><a href={href('me')} class="wordmark" aria-label={`${site.name}, home`} aria-current={route() === 'me' ? 'page' : undefined} onClick={() => { setOpen(false); if (route() === 'me') scrollTo({ top: 0, behavior: reducedMotion() ? 'instant' : 'smooth' }); }}>{site.name}</a></Show>
    <div class="flex items-start gap-1 pointer-events-auto"><Show when={route() !== '404'}><Radio /></Show>
      <button ref={e => { btn = e; }} type="button" class="chip px-4 min-w-24" aria-expanded={open() ? 'true' : 'false'} aria-controls="menu" onClick={() => setOpen(o => !o)}>{open() ? 'Close' : 'Menu'}</button></div>
    <nav id="menu" ref={e => { panel = e; }} class={['menu pointer-events-auto', { open: open() }]} aria-label="Main" inert={!open()}>
      <For each={routes}>{(r, i) => <a href={href(r.name)} class="slat" aria-current={route() === r.name ? 'page' : undefined} style={{ '--c': r.color, '--k': r.ink, '--i': i() }} onClick={() => setOpen(false)}><span class="slat-name">{r.label}</span><span class="slat-side"><span>{r.name === 'me' && version() === 1 ? first.note : r.note}</span><code aria-hidden="true" ref={e => { lines[i()] = e; }}>{code[r.name]}</code></span></a>}</For>
    </nav>
  </header>;
}
