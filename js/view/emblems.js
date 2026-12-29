// Emblems drawn for this viewer, one per kind of news. Paths on a 24 by 24 grid.
const PATHS = {
  raven: 'M3 8l5-1c1-3 4-4 7-3l5 3-4 1c1 5-2 9-6 11l1 2H8l-1-4c-3-1-4-3-4-6l3 2zM14 6.2a1 1 0 100 2 1 1 0 000-2z',
  dragon: 'M12 21L7 15l1-4-5-6 6 2 1-4 2 3 2-3 1 4 6-2-5 6 1 4zM8.5 11.5l2.5 1.6-.4-2zM15.500 11.500l-2.500 1.600.4-2z',
  immortal: 'M12 2l4 4-1 4 6 1-3 5-2 6H8l-2-6-3-5 6-1-1-4zM12 11l-2.500 4 2.500 4 2.500-4z',
  shrine: 'M4 21v-3h3V9L5 7l7-5 7 5-2 2v9h3v3zM12 8c-2 3-3 4-3 6a3 3 0 006 0c0-2-1-3-3-6z',
  punisher: 'M4 3l5 5h6l5-5v7l-3 3v3l-3 5h-4l-3-5v-3l-3-3zM8.500 11.500v1.800l2.500 1zM15.500 11.500v1.800l-2.500 1z',
  chest: 'M4 5h16l2 5v10H2V10zM5 7l-1 3h5V9h6v1h5l-1-3zM11 11v4h2v-4z',
  ship: 'M11 2h2v2l6 3-6 3v4h9l-3 7H5l-3-7h9V9L6 8l5-3z',
  protector: 'M9 2h6l1 4 5 1v7h-3v-3h-1l-1 4 1 7h-4l-1-6-1 6H7l1-7-1-4H6v3H3V7l5-1zM10 4v1.500h4V4z',
  warhead: 'M12 1c3 2 4 5 4 9v5l4 4v3l-5-2H9l-5 2v-3l4-4v-5c0-4 1-7 4-9zM12 6a2 2 0 100 4 2 2 0 000-4z',
  payload: 'M3 8l5-4h8l5 4v9h-2a3 3 0 01-6 0h-2a3 3 0 01-6 0H3zM6 9v3h5V9zM13 9v3h5V9z',
  beacon: 'M11 9h2l2 12H9zM12 3a2.500 2.500 0 110 5 2.500 2.500 0 010-5zM5 1l1.500 1.300a5 5 0 000 6.400L5 10a7 7 0 010-9zM19 1l-1.500 1.300a5 5 0 010 6.400L19 10a7 7 0 000-9z',
  swarm: 'M12 7c3 0 4 2 4 5s-2 9-4 10c-2-1-4-7-4-10s1-5 4-5zM9 7C5 7 4 4 5 1c1 2 3 3 5 4zM15 7c4 0 5-3 4-6-1 2-3 3-5 4zM7 11l-5-1 4 4zM7 15l-4 4 5-1zM17 11l5-1-4 4zM17 15l4 4-5-1z',
  temple: 'M12 2l3 4h-1v2h3v4h3v4h2v5h-8v-5h-4v5H2v-5h2v-4h3V8h3V6H9z',
  spider: 'M12 8a4 5 0 110 11 4 5 0 010-11zM12 3a2.500 2.500 0 110 5 2.500 2.500 0 010-5zM8 10L3 8l1-5 1.500.3L5 7l4 1.500zM16 10l5-2-1-5-1.500.3L19 7l-4 1.500zM7.500 14L3 15l-1 6h1.500l1-5 3-.5zM16.500 14l4.500 1 1 6h-1.500l-1-5-3-.5z',
  altar: 'M3 21v-3h3l1-6H4V9h16v3h-3l1 6h3v3zM12 1l3 4-3 3-3-3z',
  terror: 'M12 22c-2-3-2-5-1-8-3 2-6 1-8-2 3 1 5 0 6-2C5 9 4 6 5 2c2 3 4 4 6 5V2h2v5c2-1 4-2 6-5 1 4 0 7-4 8 1 2 3 3 6 2-2 3-5 4-8 2 1 3 1 5-1 8z',
  golem: 'M8 3h8l1 4 5 2v8l-3 3-2-3v-4l-1 8H8l-1-8v4l-2 3-3-3V9l5-2zM9.500 6v2h2V6zM12.500 6v2h2V6z',
  cavalry: 'M7 21c0-5 1-7 4-9l-5 1-2-3 5-5 2-4 2 3c5 1 7 6 7 17zM10.500 7a1 1 0 100 2 1 1 0 000-2z',
  fort: 'M3 3h4v3h3V3h4v3h3V3h4v7l-3 2v9h-4v-5h-4v5H6v-9l-3-2z',
  keep: 'M2 6h3v2h2V6h2V2h2v2h2V2h2v4h2v2h2V6h3v15h-7v-5h-6v5H2zM11 9v4h2V9z',
  core: 'M12 1l9 7-3 12H6L3 8zM12 6l-5 4 2 7h6l2-7zM12 9l2 2-2 4-2-4z',
  camp: 'M5 2l7 7 7-7 1 4-6 5 6 7 1 4-3-1-6-7-6 7-3 1 1-4 6-7-6-5z',
  boss: 'M12 2c5 0 9 3 9 8 0 3-1 5-3 6v5h-3v-3h-1.500v3h-3v-3H9v3H6v-5c-2-1-3-3-3-6 0-5 4-8 9-8zM8 9a2.200 2.200 0 100 4.400A2.200 2.200 0 008 9zM16 9a2.200 2.200 0 100 4.400A2.200 2.200 0 0016 9z',
  level: 'M12 2l9 9h-5v5H8v-5H3zM8 18h8v3H8z',
  wipe: 'M12 2c4 0 7 3 7 7 0 3-1 4-3 5v3H8v-3c-2-1-3-2-3-5 0-4 3-7 7-7zM9 8a1.800 1.800 0 100 3.600A1.800 1.800 0 009 8zM15 8a1.800 1.800 0 100 3.600A1.800 1.800 0 0015 8zM4 18l16 2v2L4 20zM20 18v.8l-6 .7zM4 22v-.8l6-.7z',
  heroic: 'M12 1l2.500 6.500L21 5l-3.500 6L23 14l-6.500.5L17 21l-5-4-5 4 .5-6.500L1 14l5.500-3L3 5l6.500 2.500zM12 9.500a3 3 0 100 6 3 3 0 000-6z',
  swords: 'M3 3l9 9-2 2-9-9zM21 3l-9 9 2 2 9-9zM7 14l3 3-4 4-3-3zM17 14l-3 3 4 4 3-3z',
};

const NS = 'http://www.w3.org/2000/svg';

export const EMBLEMS = Object.keys(PATHS);

export function emblem(name) {
  const icon = document.createElementNS(NS, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', PATHS[name]);
  path.setAttribute('fill-rule', 'evenodd');
  icon.append(path);
  return icon;
}
