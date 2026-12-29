import { createEffect, Match, onSettled, Show, Switch } from 'solid-js';
import { route } from './lib/router';
import { routeInfo } from './content/routes';
import { Nav } from './components/Nav';
import { Footer } from './components/Footer';
import { VersionToggle } from './components/VersionToggle';
import { cursorColor } from './components/ui';
import { mountCynosure } from './scenes/cynosure';
import Me from './routes/Me';
import MoreMe from './routes/MoreMe';
import Donate from './routes/Donate';
import Contact from './routes/Contact';
import NotFound from './routes/NotFound';
import { FirstWall } from './prototype1/FirstWall';
import { version } from './lib/version';

function Cynosure() {
  let c!: HTMLCanvasElement, f!: HTMLSpanElement;
  onSettled(() => { const s = mountCynosure(c, f, () => cursorColor[route()]); return () => s.destroy(); });
  return <><canvas ref={e => { c = e; }} class="cynosure" aria-hidden="true" /><span ref={e => { f = e; }} class="iris-label mono" aria-hidden="true" /></>;
}
export function App() {
  createEffect(route, r => { document.title = r === 'me' ? 'Perspective2077' : `${routeInfo(r).label} | Perspective2077`; });
  return <>
    <Nav />
    <main id="main" tabindex="-1" class="outline-none"><Switch fallback={<Show when={version() === 2} fallback={<FirstWall />}><NotFound /></Show>}>
      <Match when={route() === 'me'}><Me /></Match><Match when={route() === 'more-me'}><MoreMe /></Match><Match when={route() === 'donate'}><Donate /></Match><Match when={route() === 'contact'}><Contact /></Match>
    </Switch><Show when={route() !== '404'}><Footer /></Show></main>
    <VersionToggle />
    <Show when={route() !== '404'}><Cynosure /></Show>
  </>;
}
