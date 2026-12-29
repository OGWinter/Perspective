import { createEffect, createSignal, For, onSettled, Show } from 'solid-js';
import { Btn, Cover } from '../components/ui';
import { FileButton, NEXT, PAUSE, PLAY, PREV } from '../components/Radio';
import { clock, current, duration, error, list, loading, next, play, playId, playing, prev, seek, time, toggle } from '../lib/audio';
import { rotation } from '../content/music';
import { movies } from '../content/movies';
import { games } from '../content/games';
import { mountPianist, type PianistScene, type ShotName } from '../scenes/pianist';
import { site } from '../site.config';
import { decode } from '../lib/decode';

function Music() {
  let c!: HTMLCanvasElement; const [scene, setScene] = createSignal<PianistScene | null>(null); const [load, setLoad] = createSignal(0); const [fail, setFail] = createSignal(''); const [shot, setShot] = createSignal<ShotName>('wide');
  onSettled(() => { let s: PianistScene | null = null, gone = false; const leave = new AbortController(), failed = (e: Error) => { if (!gone) setFail(e.message); }; mountPianist(c, site.pianist, site.notes, setLoad, setShot, failed, leave.signal).then(v => { if (gone) v.destroy(); else { s = v; setScene(v); } }, failed); return () => { gone = true; leave.abort(); s?.destroy(); }; });
  createEffect(() => [scene(), current().colors[1]] as const, ([s, col]) => s?.tint(col));
  const Ico = (p: { d: string }) => <svg viewBox="0 0 24 24" class="size-6" aria-hidden="true"><path fill="currentColor" d={p.d} /></svg>;
  return <section id="music" class="night relative overflow-hidden text-bone">
    <canvas ref={e => { c = e; }} class={['absolute inset-x-0 top-0 h-svh min-h-[640px] w-full', { hidden: !!fail() }]} role="img" aria-label="An android pianist in a black tailcoat plays a concert grand under a huge moon" />
    <Show when={load() < 1 && !fail()}><div class="absolute inset-x-0 top-[44svh] mx-auto w-64"><p class="mono">Tuning the piano, {Math.round(load() * 100)}%</p><div class="mt-2 h-2 bg-[#1b1a38]"><div class="h-full bg-bone" style={{ width: `${load() * 100}%` }} /></div></div></Show>
    <div class="relative flex h-svh min-h-[640px] flex-col justify-end gap-5 px-4 pt-24 pb-6 lg:flex-row-reverse lg:items-end lg:justify-between sm:px-8 sm:pb-8">
      <h1 class={['display stage-title lg:max-w-[6ch] lg:text-right', { away: shot() !== 'wide' }]}>Under the moon</h1>
      <div class="deck"><div class="deck-art"><For each={[current()]}>{t => <Cover kind={t.art} />}</For></div>
        <div class="grow"><p class="text-2xl font-semibold leading-tight">{current().title}</p><p class="text-bone/80">{current().artist}</p>
          <div class="mt-3 flex items-center gap-3"><span class="mono">{clock(time())}</span><input id="deck-seek" type="range" class="range grow" aria-label="Position" min="0" max={Math.max(1, Math.round(duration()))} value={Math.round(time())} onInput={e => seek(+e.currentTarget.value)} /><span class="mono">{clock(duration())}</span></div></div>
        <div class="flex"><button type="button" class="deck-key" aria-label="Previous track" onClick={prev}><Ico d={PREV} /></button><button type="button" class="deck-key deck-play" aria-label={playing() ? 'Pause' : 'Play'} onClick={() => void toggle()}><Ico d={playing() ? PAUSE : PLAY} /></button><button type="button" class="deck-key" aria-label="Next track" onClick={next}><Ico d={NEXT} /></button></div>
        <p class="basis-full text-sm" role="status">{error() || (loading() ? 'Loading tape' : playing() ? (current().art === 'file' ? 'He is playing what he can hear in your file.' : 'Those are the real notes.') : 'His hands are on the keys. Press play.')}</p></div>
    </div>
    <div class="relative px-4 py-16 sm:px-8"><div class="mx-auto grid max-w-[1400px] gap-x-16 gap-y-12 lg:grid-cols-2">
      <div><h2 class="text-3xl font-bold">On this tape</h2><ul class="mt-6"><For each={list()}>{(t, i) => <li><button type="button" class={['track', { on: current().id === t.id }]} onClick={() => { if (current().id === t.id) void toggle(); else void play(i()); }}><span class="track-art"><Cover kind={t.art} /></span><span class="grow text-left"><b>{t.title}</b><small>{t.note}</small></span><Ico d={current().id === t.id && playing() ? PAUSE : PLAY} /></button></li>}</For></ul></div>
      <div><h2 class="text-3xl font-bold">What I listen to</h2><ul class="mt-6"><For each={rotation}>{r => <li class="rota"><span><b>{r.name}</b><small>{r.line}</small></span>{r.track ? <Btn kind="hairline" onPress={() => playId(r.track!)}>{current().id === r.track && playing() ? 'Pause' : 'Play a tape'}</Btn> : <FileButton class="btn btn-hairline">Add your copy</FileButton>}</li>}</For></ul>
        <p class="mt-5 text-bone/80">Files you add play from your own device and are never uploaded.</p></div></div></div>
  </section>;
}

function Movies() {
  const [open, setOpen] = createSignal(0);
  return <section id="movies" class="bg-red text-black" aria-labelledby="movies-h">
    <h2 id="movies-h" class="px-4 pt-24 text-3xl font-bold sm:px-8">Movies</h2>
    <ul class="mt-6"><For each={movies}>{(m, i) => <li class={['film', { open: open() === i() }]}>
      <button type="button" class="film-name" aria-expanded={open() === i() ? 'true' : 'false'} onClick={() => setOpen(o => (o === i() ? -1 : i()))} style={{ '--n': m.title.length }}><span>{m.title}</span></button>
      <div class="film-body" inert={open() !== i()}><div class="film-inner"><div class="film-art"><Cover kind={m.cover} /></div><div class="film-text"><p class="text-2xl leading-snug font-semibold">{m.line}</p><p class="mt-4">{m.by}, {m.year}</p></div></div></div></li>}</For></ul>
  </section>;
}

function Games() {
  const [i, setI] = createSignal(0); let line: HTMLElement | undefined; const cur = () => games[i()];
  createEffect(i, k => { if (line) return decode(line, games[k].line, 180, 700); });
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = (i() + d + games.length) % games.length; setI(n); (document.getElementById(`game-${n}`) as HTMLElement | null)?.focus(); };
  return <section id="games" class="bg-yellow text-black"><div class="mx-auto grid max-w-[1400px] gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[1fr_minmax(0,30rem)] lg:items-center">
    <div><h2 class="text-3xl font-bold">Games</h2><div role="tablist" aria-label="Games" aria-orientation="vertical" class="mt-6" onKeyDown={key}><For each={games}>{(g, k) => <button type="button" role="tab" id={`game-${k()}`} aria-controls="game-panel" aria-selected={i() === k() ? 'true' : 'false'} tabindex={i() === k() ? 0 : -1} class={['cart-tab', { on: i() === k() }]} onClick={() => setI(k())}>{g.title}</button>}</For></div>
      <p class="mt-7 min-h-24 max-w-lg text-xl leading-relaxed"><span class="sr-only" aria-live="polite">{cur().line}</span><span aria-hidden="true" ref={e => { line = e; }}>{games[0].line}</span></p></div>
    <div class="cart-slot" id="game-panel" role="tabpanel" aria-labelledby={`game-${i()}`}><For each={[cur()]}>{g => <div class="cart"><div class="cart-grip" aria-hidden="true" /><div class="cart-art"><Cover kind={g.cover} /></div><div class="cart-label"><b>{g.title}</b><span>{g.by}, {g.year}</span></div></div>}</For></div>
  </div></section>;
}
export default function MoreMe() { return <><Music /><Movies /><Games /></>; }
