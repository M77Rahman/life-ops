import { h } from '../../vendor/preact.js';

const PATHS = {
  today: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  plan: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  journal: 'M6 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM5 18a2 2 0 0 1 2-2h12M9 8h6',
  deen: 'M19 14.5A8 8 0 1 1 10.5 5a6.5 6.5 0 0 0 8.500 9.500zM17 4v4M15 6h4',
  body: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10',
  habits: 'M20 11a8 8 0 1 0-2.300 6.300M20 5v6h-6M9 12l2 2 4-4',
  routine: 'M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0M12 8v4l3 2',
  mind: 'M9 18h6M10 21h4M8.500 15A6 6 0 1 1 15.500 15c-.6.500-.5 1.500-.5 3H9c0-1.500.1-2.500-.5-3z',
  money: 'M17 7.500A4 4 0 0 0 9 8c0 3 1 5-2 10h10M6 13h8',
  life: 'M5 20V5M5 5h12l-2.500 4L17 13H5',
  review: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  more: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  back: 'M15 5l-7 7 7 7', chevron: 'M9 5l7 7-7 7',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', theme: 'M12 4a8 8 0 1 0 0 16zM12 4a8 8 0 0 1 0 16',
  save: 'M12 4v11M8 11l4 4 4-4M5 20h14', file: 'M7 3h7l4 4v14H7zM14 3v4h4', person: 'M8 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0M5 20c1-4 4-5 7-5s6 1 7 5',
  storage: 'M5 6c0-4 14-4 14 0v12c0 4-14 4-14 0zM5 6c0 4 14 4 14 0M5 12c0 4 14 4 14 0',
};
export const icon = name => h('path', { d: PATHS[name] ?? '' });
