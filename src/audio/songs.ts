/**
 * Public-domain Christmas melodies (all published before 1900), arranged here for picked guitar, music box and
 * upright bass. Notes are "Name[octave]:beats", "-" is a rest. One chord per bar, or two split with a slash.
 */
export interface Song { name: string; bpm: number; beats: number; swing: boolean; chords: string; melody: string }

export const SONGS: Song[] = [
  { // James Pierpont, 1857
    name: 'Jingle Bells', bpm: 104, beats: 4, swing: true,
    chords: 'G G G C C D7 D7 G G G G C C D7 D7 G G G G G C G A7 D7 G G G G C G D7 G',
    melody: `D4:1 B4:1 A4:1 G4:1 D4:3 D4:.5 D4:.5 D4:1 B4:1 A4:1 G4:1 E4:4 E4:1 C5:1 B4:1 A4:1 F#4:4 D5:1 D5:1 C5:1 A4:1 B4:4
      D4:1 B4:1 A4:1 G4:1 D4:4 D4:1 B4:1 A4:1 G4:1 E4:3 E4:1 E4:1 C5:1 B4:1 A4:1 D5:1 D5:1 D5:1 D5:1 E5:1 D5:1 C5:1 A4:1 G4:2 D5:2
      B4:1 B4:1 B4:2 B4:1 B4:1 B4:2 B4:1 D5:1 G4:1.5 A4:.5 B4:4 C5:1 C5:1 C5:1.5 C5:.5 C5:1 B4:1 B4:1 B4:1 B4:1 A4:1 A4:1 B4:1 A4:2 D5:2
      B4:1 B4:1 B4:2 B4:1 B4:1 B4:2 B4:1 D5:1 G4:1.5 A4:.5 B4:4 C5:1 C5:1 C5:1.5 C5:.5 C5:1 B4:1 B4:1 B4:1 D5:1 D5:1 C5:1 A4:1 G4:4`,
  },
  { // Franz Xaver Gruber, 1818
    name: 'Silent Night', bpm: 84, beats: 3, swing: false,
    chords: 'C C C C G G C C F F C C F F C C G G C C C G C C',
    melody: `G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3
      A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3
      D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:3 C4:3`,
  },
  { // Welsh, 16th century
    name: 'Deck the Halls', bpm: 116, beats: 4, swing: true,
    chords: 'C C G C C C G C G C G G C C F C',
    melody: `G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2
      G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2
      D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2
      G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:2`,
  },
  { // English, 16th century
    name: 'We Wish You a Merry Christmas', bpm: 120, beats: 3, swing: false,
    chords: 'G G C A7 D B7 Em D7 G G D A7 D G G D7 G G',
    melody: `-:2 D4:1 G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 E4:1 E4:1 E4:1 A4:1 A4:.5 B4:.5 A4:.5 G4:.5 F#4:1 D4:1 D4:1 B4:1 B4:.5 C5:.5 B4:.5 A4:.5
      G4:1 E4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:2 D4:1 G4:1 G4:1 G4:1 F#4:2 F#4:1 G4:1 F#4:1 E4:1 D4:2 A4:1 B4:1 A4:1 G4:1
      D5:1 D4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:3 -:3`,
  },
  { // attributed to G. F. Handel / Lowell Mason, 1848
    name: 'Joy to the World', bpm: 100, beats: 4, swing: false,
    chords: 'C G/C F/G C C C C/G G/C C/G C C',
    melody: `C5:1 B4:.75 A4:.25 G4:1.5 F4:.5 E4:1 D4:1 C4:1.5 G4:.5 A4:1.5 A4:.5 B4:1.5 B4:.5 C5:1.5 C5:.5 C5:.5 B4:.5 A4:.5 G4:.5
      G4:.75 F4:.25 E4:.5 C5:.5 C5:.5 B4:.5 A4:.5 G4:.5 G4:.75 F4:.25 E4:.5 E4:.5 E4:.5 E4:.5 E4:.5 E4:.25 F4:.25 G4:1.5 F4:.25 E4:.25 D4:.5 D4:.5 D4:.5 D4:.25 E4:.25
      F4:1.5 E4:.25 D4:.25 C4:.5 C5:1 A4:.5 G4:.75 F4:.25 E4:.5 F4:.5 E4:1 D4:1 C4:4 -:4`,
  },
];

const SEMI: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
export const midi = (n: string) => { const m = /^([A-G]#?)(\d)$/.exec(n)!; return 12 * (Number(m[2]) + 1) + SEMI[m[1]]; };
export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export interface Chord { beat: number; len: number; tones: number[] }
export interface Note { beat: number; len: number; midi: number }
export function parse(s: Song): { notes: Note[]; chords: Chord[]; beats: number } {
  let beat = 0;
  const notes: Note[] = [];
  for (const tok of s.melody.trim().split(/\s+/)) {
    const [n, l] = tok.split(':'), len = Number(l);
    if (n !== '-') notes.push({ beat, len, midi: midi(n) });
    beat += len;
  }
  const bars = s.chords.split(' '), chords: Chord[] = [];
  bars.forEach((bar, i) => {
    const parts = bar.split('/');
    parts.forEach((c, k) => {
      const m = /^([A-G]#?)(m?)(7?)$/.exec(c)!, r = 48 + SEMI[m[1]] - (SEMI[m[1]] > 7 ? 12 : 0);
      chords.push({ beat: (i + k / parts.length) * s.beats, len: s.beats / parts.length, tones: [r, r + (m[2] ? 3 : 4), r + 7, m[3] ? r + 10 : r + 12] });
    });
  });
  return { notes, chords, beats: bars.length * s.beats };
}
