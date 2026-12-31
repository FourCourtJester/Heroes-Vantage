// The drawings on the buttons, and the emblems of the news. All on a 24 by 24 grid.
import { PATHS } from '../view/emblems.js';

const ICONS = {
  eye: 'M12 5C6.500 5 3 9.500 1.500 12 3 14.500 6.500 19 12 19s9-4.500 10.500-7C21 9.500 17.500 5 12 5zm0 2.500a4.500 4.500 0 110 9 4.500 4.500 0 010-9zm0 2.300a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400z',
  chevron: 'M2 6.500h5l5 6 5-6h5L12 19z',
  menu: 'M3 5h18v3H3zM3 10.500h18v3H3zM3 16h18v3H3z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  play: 'M7 4v16l13-8z',
  slower: 'M12 5v14L3 12zM21 5v14l-9-7z',
  faster: 'M3 5v14l9-7zM12 5v14l9-7z',
  spoilers: 'M12 .5L23.500 12 12 23.500.5 12zM8.300 9.800h2.500c0-.8.500-1.300 1.300-1.300s1.300.4 1.300 1.100c0 1.300-2.500 1.500-2.500 4.300h2.300c0-1.800 2.800-2 2.800-4.500 0-1.900-1.500-3-3.800-3-2.400 0-3.900 1.300-3.900 3.400zM10.800 15.200h2.500v2.400h-2.500z',
  help: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 2a8 8 0 110 16 8 8 0 010-16zM10.700 6.500h2.600V9h-2.600zM10.700 10.500h2.600v7h-2.600z',
  full: 'M4 4h6v2H7.4l4 4L10 11.4l-4-4V10H4zM20 20h-6v-2h2.6l-4-4 1.4-1.4 4 4V14h2z',
  follow: 'M12 5a7 7 0 100 14 7 7 0 000-14zm0 2.400a4.600 4.600 0 110 9.200 4.600 4.600 0 010-9.200zM10.900 1.500h2.200V7h-2.200zM10.900 17h2.200v5.500h-2.200zM1.500 10.900H7v2.200H1.500zM17 10.900h5.500v2.200H17zM10.400 10.400h3.200v3.200h-3.200z',
  glass: 'M10 2a8 8 0 016.300 12.900l5.700 5.700-2.100 2.100-5.700-5.700A8 8 0 1110 2zm0 2.700a5.300 5.300 0 100 10.600 5.300 5.300 0 000-10.600z',
  close: 'M5.500 3.500L12 10l6.500-6.500 2 2L14 12l6.500 6.500-2 2L12 14l-6.500 6.500-2-2L10 12 3.500 5.500z',
  // What happened to a hero, in the log
  hearth: PATHS.hearth,
  well: 'M12 1.500c4 5.200 7 8.800 7 13a7 7 0 01-14 0c0-4.200 3-7.800 7-13zM8 14.500a4 4 0 004 4v-1.800a2.200 2.200 0 01-2.200-2.200z',
  quest: 'M9.700 2h4.600l-.9 13h-2.800zM10 17.500h4V22h-4z',
  back: 'M12 1.500l8 8.500h-5v5.500H9V10H4zM9 17.500h6v1.800H9zM9 20.800h6v1.700H9z',
  // What the scoreboard's columns count
  kills: 'M2 2l5 1 9 9 2-2 2 2-3 3 4.5 4.5-2 2L15 17l-3 3-2-2 2-2-9-9z',
  assists: 'M7 4.5a1.25 1.25 0 012.5 0V11h.8V2.8a1.25 1.25 0 012.5 0V11h.8V3.8a1.25 1.25 0 012.5 0V12h.8V6.5a1.25 1.25 0 012.5 0V15c0 4.5-2.5 7-6 7-3 0-4.6-1.3-6-4l-3.8-4.8a1.3 1.3 0 012.2-1.3L7 14z',
  deaths: 'M12 2c5 0 8.5 3.3 8.5 8 0 2.8-1.2 4.8-3.5 6v4.5h-2V18h-1.5v3h-3v-3H9v2.5H7V16c-2.3-1.2-3.5-3.2-3.5-6C3.5 5.3 7 2 12 2zM8.2 8.2a2.4 2.4 0 100 4.8 2.4 2.4 0 000-4.8zM15.8 8.2a2.4 2.4 0 100 4.8 2.4 2.4 0 000-4.8zM12 13l-1.2 2.3h2.4z',
  siegeDamage: 'M6 2h3v2h1.5V2h3v2H15V2h3v5l-2 2v6l2 3H6l2-3V9L6 7zM4.5 19.2h15V22h-15z',
  heroDamage: 'M12 2a4 4.5 0 014 4.5c0 2-.8 3.5-2 4.3V13l5 2c1.5.7 2 2 2 4v3H3v-3c0-2 .5-3.3 2-4l5-2v-2.2c-1.2-.8-2-2.3-2-4.3A4 4.5 0 0112 2z',
  healing: 'M12 21S3 15 1.8 9.5C1 5.5 3.5 3 6.8 3 9 3 11 4.3 12 6.2 13 4.3 15 3 17.2 3c3.3 0 5.8 2.5 5 6.5C21 15 12 21 12 21z',
  selfHealing: 'M12 1a4 4.5 0 014 4.5c0 2-.8 3.5-2 4.3V11l5 2c1.5.7 2 2 2 4v5H3v-5c0-2 .5-3.3 2-4l5-2V9.8C8.8 9 8 7.5 8 5.5A4 4.5 0 0112 1zM10.7 13.3v2.3H8.4v2.6h2.3v2.3h2.6v-2.3h2.3v-2.6h-2.3v-2.3z',
  xp: 'M12 2l10 10h-5v9H7v-9H2z',
  damageTaken: 'M12 1.5l8.5 3V11c0 5.5-3.5 9.5-8.5 11.5C7 20.5 3.5 16.5 3.5 11V4.5z',
  globes: 'M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 000-19zM6 12.5C6 8.5 9 5.7 13 6c-2.5 1-4.5 3-5 6.5-.2 1.2-2 1.2-2 0z',
};

// The same two as on the author's other sites, on a 16 by 16 grid.
const SUPPORT = {
  heart: 'M8 14.25s-5.6-3.35-6.7-6.75C.5 5 2.1 2.5 4.6 2.5 6 2.5 7.2 3.3 8 4.45 8.8 3.3 10 2.5 11.4 2.5c2.5 0 4.1 2.5 3.3 5-1.1 3.4-6.7 6.75-6.7 6.75Z',
  mug: 'M2 3.25A.75.75 0 0 1 2.75 2.5h7.5a.75.75 0 0 1 .75.75V4h.75a2.75 2.75 0 0 1 0 5.5H11v1.25A2.75 2.75 0 0 1 8.25 13.5h-3.5A2.75 2.75 0 0 1 2 10.75Zm9 4.75h.75a1.25 1.25 0 0 0 0-2.5H11Z',
};

const Drawing = ({ d, className, grid = 24 }) => (
  <svg viewBox={`0 0 ${grid} ${grid}`} aria-hidden="true" className={className}>
    <path d={d} fillRule="evenodd" />
  </svg>
);

export const Icon = ({ name, className = 'size-[22px] fill-current' }) => <Drawing d={ICONS[name]} className={className} />;

export const Emblem = ({ name, className }) => <Drawing d={PATHS[name]} className={className} />;

export const SupportIcon = ({ name, className }) => <Drawing d={SUPPORT[name]} grid={16} className={className} />;
