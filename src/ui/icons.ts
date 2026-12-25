/** Hand-drawn icons on a 24 grid. Solid, slightly chunky, so they hold up at 16px over a busy scene. */
const svg = (body: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
const line = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';

export const STAR_D = 'M12 1.8l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.4l-6.4 3.7L7.2 14 1.8 9.2 9 8.4z';

export const icons = {
  gift: svg(`<path fill="currentColor" d="M2.5 7.6h8.3v4.2H2.5zM13.2 7.6h8.3v4.2h-8.3zM3.8 13.6h7v8.2H5a1.2 1.2 0 0 1-1.2-1.2zM13.2 13.6h7v7a1.2 1.2 0 0 1-1.2 1.2h-5.8z"/><path ${line} stroke-width="2.1" d="M12 6.6C9.6 6.8 6 6.3 6.3 4 6.6 1.5 10.6 1.8 12 6.6 13.4 1.8 17.4 1.5 17.7 4 18 6.3 14.4 6.8 12 6.6z"/>`),
  star: svg(`<path fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" d="${STAR_D}"/>`),
  soundOn: svg(`<path fill="currentColor" d="M2.5 8.8h4L12 4v16l-5.5-4.8h-4z"/><path ${line} d="M15.5 8.8c1.7 1.8 1.7 4.6 0 6.4M18.6 5.8c3.3 3.5 3.3 8.9 0 12.4"/>`),
  soundOff: svg(`<path fill="currentColor" d="M2.5 8.8h4L12 4v16l-5.5-4.8h-4z"/><path ${line} d="M16 9.2l5.6 5.6M21.6 9.2L16 14.8"/>`),
  pause: svg('<rect fill="currentColor" x="5" y="4" width="5" height="16" rx="1.4"/><rect fill="currentColor" x="14" y="4" width="5" height="16" rx="1.4"/>'),
  play: svg('<path fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M7 4.5l12 7.5-12 7.5z"/>'),
  again: svg(`<path ${line} d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path fill="currentColor" d="M20.6 2.2v7.2h-7.2z"/>`),
  share: svg(`<path ${line} d="M12 15V4M7.5 8L12 3.5 16.5 8M5 12.5V20h14v-7.5"/>`),
  link: svg(`<path ${line} d="M10 14.2a4 4 0 0 0 5.8.2l3.3-3.3a4 4 0 0 0-5.7-5.7l-1.3 1.3M14 9.8a4 4 0 0 0-5.8-.2l-3.3 3.3a4 4 0 0 0 5.7 5.7l1.3-1.3"/>`),
  check: svg(`<path ${line} stroke-width="3.2" d="M4.5 12.8l5 5L19.8 7"/>`),
  /** Points straight up; rotate it. */
  arrow: svg('<path fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 2.5l8 9.2h-4.6V21H8.6v-9.3H4z"/>'),
  steer: svg('<path fill="currentColor" d="M12 1.5l3.6 4.3H8.4zM12 22.5l-3.6-4.3h7.2zM1.5 12l4.3-3.6v7.2zM22.5 12l-4.3 3.6V8.4z"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>'),
} as const;
