// Monoline 24x24 icon set — stroke-only, inherits currentColor.
const ICON_PATHS = {
  bolt:     '<path d="M13 2L4.5 13.5H11L9.5 22 19 10h-6.5z"/>',
  inbox:    '<path d="M3 12h4l2 3h6l2-3h4"/><path d="M5.5 5h13l2.5 7v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>',
  wallet:   '<path d="M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2"/><path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14" r="1.2"/>',
  pen:      '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
  flame:    '<path d="M12 3c3 3.5 5 6 5 9a5 5 0 0 1-10 0c0-1.5.6-2.8 1.5-4 .3 1 .9 1.7 1.7 2 .3-2.6 1-4.8 1.8-7z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  calendarOff: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M9 15l6 4M15 15l-6 4"/>',
  play:     '<path d="M7 4.5v15l12-7.5z"/>',
  target:   '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/>',
  search:   '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-3.6-3.6"/>',
  plus:     '<path d="M12 5v14M5 12h14"/>',
  x:        '<path d="M6 6l12 12M18 6L6 18"/>',
  pencil:   '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/>',
  star:     '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.7l5.9-.8z"/>',
  copy:     '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  check:    '<path d="M5 12.5l4.5 4.5L19 7"/>',
  chevronL: '<path d="M14.5 5L8 12l6.5 7"/>',
  chevronR: '<path d="M9.5 5L16 12l-6.5 7"/>',
  download: '<path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M4 19h16"/>',
  upload:   '<path d="M12 15V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M4 19h16"/>',
  alert:    '<path d="M12 4.5L21 20H3z"/><path d="M12 10v4.5M12 17.4v.2"/>',
  key:      '<circle cx="8" cy="14" r="4"/><path d="M11 11l8-8M17 5l2 2M15 7l2 2"/>',
  swap:     '<path d="M4 8h13"/><path d="M13.5 4.5L17 8l-3.5 3.5"/><path d="M20 16H7"/><path d="M10.5 12.5L7 16l3.5 3.5"/>',
  send:     '<path d="M21 4L3 11l7 3 3 7z"/><path d="M21 4l-11 10"/>',
  receipt:  '<path d="M5 3.5h14v17l-2.3-1.6-2.4 1.6-2.3-1.6-2.4 1.6L7.3 19 5 20.5z"/><path d="M9 8.5h6M9 12.5h6"/>',
  sprout:   '<path d="M12 21v-8"/><path d="M12 13c0-3.3-2.7-6-6-6 0 3.3 2.7 6 6 6z"/><path d="M12 13c0-3.9 3.1-7 7-7 0 3.9-3.1 7-7 7z"/>',
  sparkle:  '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  board:    '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M9 4.5v15M15 4.5v15"/>',
  flag:     '<path d="M5 21V4"/><path d="M5 5h11l-1.6 3.5L16 12H5z"/>',
  trash:    '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  scissors: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.7 8.2L20 19M8.7 15.8L20 5"/>',
  dot:      '<circle cx="12" cy="12" r="4.5"/>',
  arrowDown:'<path d="M12 5v13"/><path d="M6.5 12.5L12 18l5.5-5.5"/>',
  command:  '<path d="M9 9V6a3 3 0 1 0-3 3zm0 0v6m0-6h6m-6 6H6a3 3 0 1 0 3 3zm6-6V6a3 3 0 1 1 3 3zm0 0v6m0 0h3a3 3 0 1 1-3 3z"/>',
  sun:      '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:     '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>',
  gauge:    '<path d="M12 21a9 9 0 1 1 9-9"/><path d="M12 12l4.5-4.5"/><path d="M21 12h-1.5"/>',
  clock:    '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2.5"/>',
  layers:   '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 17.5l9 5 9-5" transform="translate(0 -1.5)"/>',
};

function icon(name, cls = '') {
  const d = ICON_PATHS[name];
  if (!d) return '';
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
