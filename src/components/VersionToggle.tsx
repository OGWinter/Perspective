import { Show } from 'solid-js';
import { flip, route } from '../lib/router';
import { setVersion, version } from '../lib/version';

/** Flips between the two prototypes. Only the home page and the wall differ, so it only shows there. */
export function VersionToggle() {
  const next = () => (version() === 2 ? 1 : 2);
  return <Show when={route() === 'me' || route() === '404'}>
    <button type="button" class={['version', { 'at-wall': route() === '404', two: version() === 2 }]} aria-label={`Prototype ${version()} is showing. Switch to prototype ${next()}`} onClick={() => { const v = next(); void flip(() => setVersion(v)); }}>
      <span>Prototype</span><i aria-hidden="true"><b>1</b><b>2</b></i>
    </button>
  </Show>;
}
