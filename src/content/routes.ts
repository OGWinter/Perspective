import type { RouteInfo } from '../lib/types';

export const routes: RouteInfo[] = [
  { name: 'me', label: 'Me', color: '#C6FF1A', ink: '#000000', note: 'The name, a billboard, an android thinking' },
  { name: 'more-me', label: 'More me', color: '#EDEEE8', ink: '#000000', note: 'Music, movies, games' },
  { name: 'donate', label: 'Donate', color: '#FF2E88', ink: '#000000', note: 'Ko-fi, QR code, custom amount' },
  { name: 'contact', label: 'Contact', color: '#1B2BFF', ink: '#FFFFFF', note: 'Form, GitHub, Discord' },
];
export const wall: RouteInfo = { name: '404', label: 'The wall', color: '#FF1F2D', ink: '#FFFFFF', note: 'Nothing past here' };
export const routeInfo = (n: string): RouteInfo => routes.find(r => r.name === n) ?? wall;
