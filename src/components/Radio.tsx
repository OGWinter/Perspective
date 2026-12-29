import { createEffect, createSignal, For, Show } from 'solid-js';
import { addFiles, clock, current, duration, error, list, loading, next, play, playing, prev, seek, setVolume, time, toggle, volume } from '../lib/audio';

/** Tape moves from the left reel to the right one as the track plays. */
export function Cassette(p: { class?: string; mini?: boolean }) {
  const done = () => (duration() ? time() / duration() : 0);
  const reel = (cx: number, r: () => number) => <g><circle cx={cx} cy="60" r={r()} fill="#17120f" /><g class="reel" style={{ 'transform-origin': `${cx}px 60px` }}><circle cx={cx} cy="60" r="12" fill="#EDEEE8" /><path fill="#000" d={`M${cx - 2.500} 48h5v6h-5zM${cx - 2.500} 66h5v6h-5zM${cx - 12} 57.500h6v5h-6zM${cx + 6} 57.500h6v5h-6z`} /></g></g>;
  return <svg class={[p.class ?? '', { spin: playing() }]} viewBox="0 0 200 126" aria-hidden="true">
    <path fill={p.mini ? 'currentColor' : current().colors[0]} d="M8 0h184l8 8v104l-14 14H14L0 112V8z" />
    <Show when={!p.mini}><path fill={current().colors[1]} d="M12 10h176v24H12z" /><path fill="#000" d="M12 86h176v5H12zM40 126l8-22h104l8 22z" /><path fill={current().colors[0]} d="M62 111h7v7h-7zM131 111h7v7h-7zM96.500 108h7v7h-7z" /></Show>
    <path fill={p.mini ? '#000' : '#2a2b2e'} d="M30 40h140v40H30z" />
    <svg x="34" y="42" width="132" height="36" viewBox="34 42 132 36">{reel(62, () => 36 - done() * 17)}{reel(138, () => 19 + done() * 17)}</svg>
    <path fill={p.mini ? 'currentColor' : current().colors[0]} fill-rule="evenodd" d="M12 36h176v48H12zM34 42v36h132V42z" />
  </svg>;
}
const Key = (p: { label: string; path: string; wide?: boolean; on?: boolean; act: () => void }) => <button type="button" class={['key', { 'key-wide': p.wide, 'key-on': p.on }]} aria-label={p.label} onClick={() => p.act()}><svg viewBox="0 0 24 24" class="size-6" aria-hidden="true"><path fill="currentColor" d={p.path} /></svg></button>;
export const PLAY = 'M6 3v18l15-9z', PAUSE = 'M5 3h5v18H5zM14 3h5v18h-5z', PREV = 'M4 3h4v18H4zM21 3v18L9 12z', NEXT = 'M16 3h4v18h-4zM3 3v18l12-9z';
export function FileButton(p: { class?: string; children: any }) { return <label class={p.class ?? 'file'}><input type="file" accept="audio/*" multiple class="sr-only" onChange={e => { const i = e.currentTarget as HTMLInputElement; if (i.files) addFiles(i.files); i.value = ''; }} /><span>{p.children}</span></label>; }

export function Radio() {
  const [open, setOpen] = createSignal(false); let box!: HTMLDivElement, btn!: HTMLButtonElement;
  createEffect(open, o => {
    if (!o) return;
    const away = (e: PointerEvent) => { if (!box.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.focus(); } };
    addEventListener('pointerdown', away); addEventListener('keydown', esc); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc); };
  });
  return <div ref={e => { box = e; }} class="relative">
    <button ref={e => { btn = e; }} type="button" class="chip px-3" aria-expanded={open() ? 'true' : 'false'} aria-controls="radio" aria-label={open() ? 'Close radio' : 'Open radio'} onClick={() => setOpen(o => !o)}><Cassette mini class="h-6 w-auto" /></button>
    <section id="radio" class={['radio', { open: open() }]} aria-label="Radio" inert={!open()}>
      <div class="relative"><Cassette class="block w-full" /><div class="tape-label"><b>{current().title}</b><span>{current().artist}</span></div></div>
      <div class="flex items-center gap-3 px-1 pt-3"><span class="mono w-10">{clock(time())}</span><input id="radio-seek" type="range" class="range grow" aria-label="Position" min="0" max={Math.max(1, Math.round(duration()))} step="1" value={Math.round(time())} onInput={e => seek(+e.currentTarget.value)} /><span class="mono w-10 text-right">{clock(duration())}</span></div>
      <div class="mt-3 flex gap-1"><Key label="Previous track" path={PREV} act={prev} /><Key wide on={playing()} label={playing() ? 'Pause' : 'Play'} path={playing() ? PAUSE : PLAY} act={() => void toggle()} /><Key label="Next track" path={NEXT} act={next} /></div>
      <div class="mt-3 flex items-center gap-3 px-1"><label for="radio-vol" class="text-sm">Volume</label><input id="radio-vol" type="range" class="range grow" min="0" max="1" step="0.01" value={volume()} onInput={e => setVolume(+e.currentTarget.value)} /></div>
      <ul class="mt-3"><For each={list()}>{(t, i) => <li><button type="button" class={['tape-row', { on: current().id === t.id }]} onClick={() => void play(i())}><span class="size-3 shrink-0" style={{ background: t.colors[0] }} /><span class="truncate">{t.title}</span></button></li>}</For></ul>
      <FileButton class="file mt-2">Play a file from this device</FileButton>
      <p class="min-h-5 pt-1 text-sm" role="status">{error() || (loading() ? 'Loading tape' : '')}</p>
    </section>
  </div>;
}
