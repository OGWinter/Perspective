import { Billboard } from '../sections/Billboard';
import { Hero } from '../sections/Hero';
import { Netrunner } from '../sections/Netrunner';
import { href } from '../lib/router';

export default function Me() {
  return <><Hero /><Billboard /><Netrunner /><section class="bg-lime text-black"><a class="onward" href={href('more-me')}><span>More me</span><small>Music, movies, games</small></a></section></>;
}
