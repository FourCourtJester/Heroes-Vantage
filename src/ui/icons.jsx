// The drawings on the buttons, and the emblems of the news. All on a 24 by 24 grid.
import { PATHS } from '../view/emblems.js';

const ICONS = {
  eye: 'M12 5C6.500 5 3 9.500 1.500 12 3 14.500 6.500 19 12 19s9-4.500 10.500-7C21 9.500 17.500 5 12 5zm0 2.500a4.500 4.500 0 110 9 4.500 4.500 0 010-9zm0 2.300a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400z',
  chevron: 'M2 6.500h5l5 6 5-6h5L12 19z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  play: 'M7 4v16l13-8z',
  slower: 'M12 5v14L3 12zM21 5v14l-9-7z',
  faster: 'M3 5v14l9-7zM12 5v14l9-7z',
  spoilers: 'M12 .5L23.500 12 12 23.500.5 12zM8.300 9.800h2.500c0-.8.500-1.300 1.300-1.300s1.300.4 1.300 1.100c0 1.300-2.500 1.500-2.500 4.300h2.300c0-1.800 2.800-2 2.800-4.500 0-1.900-1.500-3-3.800-3-2.400 0-3.900 1.300-3.900 3.400zM10.800 15.200h2.500v2.400h-2.500z',
  globe: 'M12 2a10 10 0 100 20 10 10 0 000-20zM9 4.600C8 6 7.500 8 7.300 11H4.100A8 8 0 019 4.600zM4.100 13h3.200c.2 3 .7 5 1.700 6.400A8 8 0 014.100 13zM12 20c-1.300 0-2.500-2.700-2.700-7h5.400c-.2 4.300-1.400 7-2.700 7zM9.300 11C9.500 6.700 10.700 4 12 4s2.500 2.700 2.700 7zM15 19.400c1-1.400 1.500-3.400 1.700-6.400h3.200a8 8 0 01-4.900 6.400zM16.700 11c-.2-3-.7-5-1.700-6.400A8 8 0 0119.900 11z',
  table: 'M3 4h5v4H3zM10 4h11v4H10zM3 10h5v4H3zM10 10h11v4H10zM3 16h5v4H3zM10 16h11v4H10z',
  folder: 'M3 5h7l2 3h9v11H3zM5 10v7h14v-7z',
  whole: 'M3 3h7v2H5v5H3zM14 3h7v7h-2V5h-5zM3 14h2v5h5v2H3zM19 14h2v7h-7v-2h5zM9 9h6v6H9z',
  full: 'M4 4h6v2H7.4l4 4L10 11.4l-4-4V10H4zM20 20h-6v-2h2.6l-4-4 1.4-1.4 4 4V14h2z',
  shut: 'M7 10V7a5 5 0 0110 0v3h-2.400V7a2.600 2.600 0 00-5.200 0v3z',
  ajar: 'M7 10V6a5 5 0 019.800-1.400l-2.300.7A2.600 2.600 0 009.400 6v4z',
  padlock: 'M4 10h16v11H4zM10.800 13v5h2.400v-5z',
};

const Drawing = ({ d, className }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path d={d} fillRule="evenodd" />
  </svg>
);

export const Icon = ({ name, className = 'size-[22px] fill-current' }) => <Drawing d={ICONS[name]} className={className} />;

export const Emblem = ({ name, className }) => <Drawing d={PATHS[name]} className={className} />;

/** Open to offer the camera, shut while it stays with whoever is picked. */
export const Padlock = ({ shut, className = 'size-[22px] fill-current' }) => (
  <Drawing d={ICONS[shut ? 'shut' : 'ajar'] + ICONS.padlock} className={className} />
);
