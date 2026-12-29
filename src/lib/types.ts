export type RouteName = 'me' | 'more-me' | 'donate' | 'contact' | '404';
export type TransitionStyle = 'glitch' | 'network' | 'crt';
export interface RouteInfo { name: RouteName; label: string; color: string; ink: string; note: string }
export interface Track { id: string; title: string; artist: string; src: string; colors: [string, string, string]; art: ArtKind; note: string }
export type ArtKind = 'moon' | 'phone' | 'grid' | 'train' | 'file';
/** A running visual. Every scene returns one of these so components can clean up. */
export interface Scene { destroy(): void }
