import { For } from 'solid-js';
import { routes } from '../content/routes';
import { site } from '../site.config';
import { chooseTransition, href, transitionChoice, type TransitionChoice } from '../lib/router';
import { Barcode, Clock, FakeIp, icons } from './ui';

const opts: [TransitionChoice, string][] = [['mix', 'Mix'], ['glitch', 'Glitch'], ['network', 'Network'], ['crt', 'CRT']];
export function Footer() {
  return <footer class="bg-black text-bone px-4 sm:px-8 pt-14 pb-8">
    <div class="mx-auto grid max-w-[1400px] gap-10 md:grid-cols-[1.2fr_1fr_1fr]">
      <div><Barcode text="PERSPECTIVE2077" class="h-16 w-full max-w-md text-bone" /><p class="mono mt-3 text-steel"><FakeIp /> &nbsp; <Clock /></p></div>
      <nav aria-label="Footer"><ul class="grid grid-cols-2 gap-x-6"><For each={routes}>{r => <li><a class="foot" href={href(r.name)}>{r.label}</a></li>}</For><li><a class="foot" href={href('404')}>The wall</a></li></ul>
        <div class="mt-4 flex gap-2"><a class="social" href={site.links.github.url} target="_blank" rel="noopener noreferrer" aria-label="GitHub"><svg viewBox="0 0 24 24" class="size-6" aria-hidden="true"><path fill="currentColor" d={icons.github} /></svg></a><a class="social" href={site.links.discord.url} target="_blank" rel="noopener noreferrer" aria-label="Discord"><svg viewBox="0 0 24 24" class="size-6" aria-hidden="true"><path fill="currentColor" d={icons.discord} /></svg></a></div></nav>
      <fieldset><legend class="mb-2">Page change effect</legend><div class="grid grid-cols-4 gap-px bg-iron"><For each={opts}>{([v, l]) => <button type="button" class={['opt', { on: transitionChoice() === v }]} aria-pressed={transitionChoice() === v ? 'true' : 'false'} onClick={() => chooseTransition(v)}>{l}</button>}</For></div></fieldset>
    </div>
  </footer>;
}
