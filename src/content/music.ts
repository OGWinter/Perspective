import type { Track } from '../lib/types';

/** Drop an mp3 in public/audio and add a line here. The radio, the player and the visualiser all pick it up. */
export const tracks: Track[] = [
  { id: 'moonlight', title: 'Moonlight Sonata', artist: 'Beethoven, first movement', src: 'audio/moonlight.mp3', colors: ['#EDEEE8', '#8FA2FF', '#0B0A1E'], art: 'moon', note: 'The opening bars, arranged to loop' },
  { id: 'brick-phone', title: 'Brick phone', artist: 'House tape, rap', src: 'audio/brick-phone.mp3', colors: ['#FF4B14', '#FCEE0A', '#1A0500'], art: 'phone', note: '84 bpm, 808s, a choir through a bad speaker' },
  { id: 'riot-grid', title: 'Riot grid', artist: 'House tape, punk', src: 'audio/riot-grid.mp3', colors: ['#FF2E88', '#FFFFFF', '#1C0010'], art: 'grid', note: '178 bpm, three chords, one minute' },
  { id: 'last-train', title: 'Last train', artist: 'House tape, synth', src: 'audio/last-train.mp3', colors: ['#19E3FF', '#C6FF1A', '#00141A'], art: 'train', note: '100 bpm, for walking home at night' },
];

/** What I listen to. `track` plays a built-in tape; without it the button asks for your own file. */
export const rotation: { name: string; line: string; track?: string }[] = [
  { name: 'The Eminence in Shadow OST', line: 'The reason someone is playing piano under a moon.' },
  { name: 'Kanye West', line: 'Loud, strange, never the same record twice.' },
  { name: 'Rap and hip-hop', line: 'Drums first, everything else after.', track: 'brick-phone' },
  { name: 'Punk', line: 'Finished before you get tired of it.', track: 'riot-grid' },
  { name: 'Cool tunes', line: 'No genre. If it moves, it goes on the tape.', track: 'last-train' },
];
