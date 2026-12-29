import { createSignal } from 'solid-js';
import { store } from './env';

/** Which design is on screen. 1 is the first prototype (src/prototype1/), 2 is the current one. The choice is remembered. */
export type Version = 1 | 2;
const [version, set] = createSignal<Version>(store.get('prototype') === '1' ? 1 : 2);
export { version };
export const setVersion = (v: Version) => { set(v); store.set('prototype', String(v)); };
