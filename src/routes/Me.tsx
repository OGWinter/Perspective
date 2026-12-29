import { Show } from 'solid-js';
import { Billboard } from '../sections/Billboard';
import { Hero } from '../sections/Hero';
import { Netrunner } from '../sections/Netrunner';
import { FirstAndroid } from '../prototype1/FirstAndroid';
import { NameHero } from '../prototype1/NameHero';
import { href } from '../lib/router';
import { version } from '../lib/version';

export default function Me() {
  return <><Show when={version() === 2} fallback={<NameHero />}><Hero /></Show><Billboard /><Show when={version() === 2} fallback={<div class="p1"><FirstAndroid /></div>}><Netrunner /></Show><section class="bg-lime text-black"><a class="onward" href={href('more-me')}><span>More me</span><small>Music, movies, games</small></a></section></>;
}
