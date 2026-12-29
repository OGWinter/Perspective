import { createSignal, onSettled, Show } from 'solid-js';
import { mountWatcher, type WatcherScene } from '../scenes/watcher';
import { site } from '../site.config';

/** The words are there from the first paint. The head fades in behind them when it has loaded. Without WebGL or the file, a still picture takes its place. */
export function Hero() {
  let c!: HTMLCanvasElement, scene: WatcherScene | undefined, gone = false; const leave = new AbortController(); const [on, setOn] = createSignal(false), [still, setStill] = createSignal(false);
  onSettled(() => {
    const start = () => { if (!gone) mountWatcher(c, site.watcher, () => setOn(true), () => setStill(true), leave.signal).then(s => { if (gone) s.destroy(); else scene = s; }, () => { if (!gone) setStill(true); }); };
    const wait = 'requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 600 }) : setTimeout(start, 60);
    return () => { gone = true; leave.abort(); if ('cancelIdleCallback' in window) cancelIdleCallback(wait as number); else clearTimeout(wait); scene?.destroy(); };
  });
  return <section class="watch">
    <h1 class="sr-only">Perspective2077</h1>
    <canvas ref={e => { c = e; }} class={['watch-canvas', { on: on() }]} role="img" aria-label="A hooded, masked head in the dark. Only the eyes are uncovered, and they look back at you." />
    <Show when={still()}><img class="watch-still" src="img/watcher.jpg" alt="" /></Show>
    <div class="watch-text"><p>Look long enough and it looks back.</p><span>Scroll down</span></div>
  </section>;
}
