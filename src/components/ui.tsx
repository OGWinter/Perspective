import { createSignal, onSettled } from 'solid-js';
import type { ArtKind, RouteName } from '../lib/types';
import type { CoverKind } from '../content/movies';
import { code39 } from '../lib/barcode';
import { mountCover } from '../scenes/covers';

/** Every route has its own button: block (Me), hairline (More me), ticket (Donate), bracket (Contact), static (the wall). */
export type BtnKind = 'block' | 'hairline' | 'ticket' | 'bracket' | 'static';
export function Btn(p: { kind: BtnKind; href?: string; external?: boolean; type?: string; disabled?: boolean; onPress?: (e: MouseEvent) => void; children: any }) {
  return p.href
    ? <a class={['btn', `btn-${p.kind}`]} href={p.href} target={p.external ? '_blank' : undefined} rel={p.external ? 'noopener noreferrer' : undefined}><span>{p.children}</span></a>
    : <button class={['btn', `btn-${p.kind}`]} type={p.type ?? 'button'} disabled={p.disabled} onClick={e => p.onPress?.(e)}><span>{p.children}</span></button>;
}
export function Barcode(p: { text: string; height?: number; class?: string }) {
  const c = () => code39(p.text);
  return <svg class={p.class ?? 'h-10 w-full'} viewBox={`0 0 ${c().width} 10`} preserveAspectRatio="none" role="img" aria-label={`Barcode: ${p.text}`}><path fill="currentColor" d={c().bars.map(([x, w]) => `M${x} 0h${w}v10h-${w}z`).join('')} /></svg>;
}
export function Cover(p: { kind: CoverKind | ArtKind; class?: string }) {
  let el!: HTMLCanvasElement;
  onSettled(() => mountCover(el, p.kind));
  return <canvas ref={e => { el = e; }} class={p.class ?? 'block size-full'} aria-hidden="true" />;
}
/** A document-range address (RFC 5737), so it never points at a real machine. */
const [now, setNow] = createSignal(new Date());
if (typeof window !== 'undefined') setInterval(() => setNow(new Date()), 1000);
export const Clock = () => <time class="tabular-nums">{now().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>;
export const FakeIp = () => <span>203.0.113.77</span>;
export const icons: Record<'github' | 'discord', string> = {
  github: 'M12 1.3a10.9 10.9 0 0 0-3.4 21.2c.5.1.7-.2.7-.5v-1.9c-3 .7-3.7-1.3-3.7-1.3-.5-1.2-1.2-1.6-1.2-1.6-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 1.7 2.6 1.2 3.2.9.1-.7.4-1.2.7-1.5-2.4-.3-5-1.2-5-5.4 0-1.2.4-2.2 1.1-2.9-.1-.3-.5-1.4.1-2.9 0 0 .9-.3 3 1.1a10.300 10.300 0 0 1 5.400 0c2.100-1.400 3-1.100 3-1.100.600 1.500.200 2.600.100 2.900.700.700 1.100 1.700 1.100 2.900 0 4.200-2.600 5.100-5 5.400.400.300.700 1 .700 2v3c0 .300.200.600.800.500A10.900 10.900 0 0 0 12 1.300z',
  discord: 'M20.300 4.600A19 19 0 0 0 15.600 3l-.600 1.200a17.600 17.600 0 0 0-6 0L8.400 3a19 19 0 0 0-4.700 1.600C.700 9 0 13.400.300 17.700a19 19 0 0 0 5.800 3l1.200-2-1.900-.900.500-.400a13.600 13.600 0 0 0 12.200 0l.500.400-1.900.900 1.200 2a19 19 0 0 0 5.800-3c.400-5-.800-9.300-3.400-13.100zM8.300 15.200c-1.100 0-2.100-1.100-2.100-2.400s.900-2.400 2.100-2.400 2.100 1.100 2.100 2.400-.900 2.400-2.100 2.400zm7.400 0c-1.100 0-2.100-1.100-2.100-2.400s.900-2.400 2.100-2.400 2.100 1.100 2.100 2.400-.900 2.400-2.100 2.400z',
};
export const cursorColor: Record<RouteName, string> = { me: '#FF1F2D', 'more-me': '#8FA2FF', donate: '#FCEE0A', contact: '#FF4B14', '404': '#FFFFFF' };
