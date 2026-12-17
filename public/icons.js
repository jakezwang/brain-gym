const shapes = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  room: '<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  book: '<path d="M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15"/>',
  journal: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18M12 8h5M12 12h4M3 7h3M3 12h3M3 17h3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5M17 3v5M3 10h18M7 14h2M12 14h2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  bars: '<path d="M4 20h16M6 16v-5M12 16V5M18 16V9"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.3"/><circle cx="12" cy="12" r="1.4"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
  activity: '<path d="M2 13h5l3-8 4 15 3-9 2 2h3"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
  scale: '<path d="M12 3v17m-5 1h10M3 7l18-2M6 7l-4 8h8zm12-1-4 8h8z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/>',
  flag: '<path d="M5 21V4q4-2 8 0t7 0v10q-4 2-7 0t-8 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2q1-5 8-5t8 5v2"/>',
  users: '<circle cx="9" cy="8" r="3.4"/><path d="M2 20v-2q0-4 7-4t7 4v2M15 5q5 1 3 6m0 3q4 1 4 5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 5 1c-.6 1-2.5 1.4-2.5 3.3M12 16h.01"/>',
  play: '<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  bulb: '<path d="M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0q-1 1-1 2H9q0-1-1-2z"/>',
  pen: '<path d="m4 16 11-11 4 4L8 20l-5 1zM13 7l4 4"/>',
  eye: '<path d="M2 12q10-14 20 0-10 14-20 0z"/><circle cx="12" cy="12" r="3"/>',
  spark: '<path d="m12 3 2.7 6.3L21 12l-6.3 2.7L12 21l-2.7-6.3L3 12l6.3-2.7z"/>',
  flask: '<path d="M9 3h6M10 3v6l-6 9q-1.5 3 2 3h12q3.5 0 2-3l-6-9V3M7 15h10"/>',
  repeat: '<path d="M4 10q1-6 8-6 5 0 8 4m0-5v5h-5M20 14q-1 6-8 6-5 0-8-4m0 5v-5h5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
};
export function icon(name, size = 20) {
  return (
    '<svg aria-hidden="true" class="icon" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
    (shapes[name] || "") +
    "</svg>"
  );
}
