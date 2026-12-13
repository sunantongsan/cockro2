'use strict';
const pict={
 food:'<path fill="#f0bb57" d="M6 17c-5-5-2-11-2-11 5 1 7 4 6 8M9 13C7 7 10 3 10 3c4 3 4 7 2 10M13 12c0-6 5-9 7-9 1 5-2 9-7 10M12 16c3-5 8-5 10-4-2 5-6 7-10 6"/><path d="m4 22 14-16" fill="none" stroke="#875b2c" stroke-width="2"/>',
 wood:'<path d="m3 13 12-9 6 3-12 11z" fill="#d39757"/><path d="M4 13v5l5 3 13-10V7L9 17z" fill="#a66c36"/><ellipse cx="6.7" cy="17" rx="3.8" ry="4.4" fill="#ebbf7b"/><ellipse cx="7" cy="17" rx="1.8" ry="2.2" fill="none" stroke="#a4703c" stroke-width="1"/>',
 metal:'<path d="m2 15 4-8 9-3 7 5-3 9-10 3z" fill="#91a4a5"/><path d="m6 7 8 1 1-4z" fill="#e0e4d5"/><path d="m6 7 8 1-4 8-8-1z" fill="#bccbc1"/><path d="m14 8 8 1-3 9-9-2z" fill="#738c91"/>',
 people:'<path d="M3 21v-2c0-5 3-7 7-7s7 2 7 7v2z" fill="#e1b377"/><circle cx="10" cy="7.3" r="4.5" fill="#f1ce99"/><path d="M17 13c3 0 5 2 5 6v2h-3c0-4 0-6-2-8m-2-9c5-2 7 5 2 7" fill="#ad9671"/>',
 map:'<path d="m2.5 5.5 6-2 7 3 6-2v15l-6 2-7-3-6 2z M8.5 3.5v15m7-12v15"/>',
 home:'<path d="m2 11 10-8 10 8 M5 10v11h14V10m-10 11v-7h6v7"/>',
 log:'<path d="M5 4h14v17H5z M8 4v17m3-12h5m-5 4h5"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m16 7-2 7-6 3 2-7z"/>',
 gate:'<path d="M3 21v-9l6-3v12m6 0V9l6 3v9 M12 14V3m-4 4 4-4 4 4"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.2 2.2m11.6 11.6L20 20M4 20l2.2-2.2M18 6l2-2"/>',
 pack:'<path d="M5 11q0-4 4-5V4q3-4 6 0v2q4 1 4 5v10H5z M8 14h8v4H8z"/>'
};
function glyph(id){const full=['food','wood','metal','people'].includes(id);return '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" '+(full?'':'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"')+'>'+pict[id]+'</svg>'}
const icons=Object.fromEntries(Object.keys(pict).map(k=>[k,glyph(k)]));
