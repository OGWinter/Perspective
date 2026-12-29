export type CoverKind = 'blast' | 'ripple' | 'lantern' | 'towers' | 'spire' | 'runner';
export interface Entry { title: string; year: string; by: string; line: string; cover: CoverKind }

/** Add a film: copy a line, change the words, pick any cover pattern. */
export const movies: Entry[] = [
  { title: 'Akira', year: '1988', by: 'Katsuhiro Otomo', line: 'A city that keeps getting rebuilt on top of its own explosion.', cover: 'blast' },
  { title: 'Ghost in the Shell', year: '1995', by: 'Mamoru Oshii', line: 'If every part of you can be swapped out, which part is asking the question?', cover: 'ripple' },
  { title: 'Innocence', year: '2004', by: 'Mamoru Oshii', line: 'The quieter, stranger second look at the same world.', cover: 'lantern' },
];
