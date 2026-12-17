// The fixed paper palette (Phase 4b review): colours that never follow the screen look. Printed sheets look the same for
// every user, whatever skin or theme the screen shows. Screen colours live only in tokens.css; this file and tokens.css
// are the only places in src/ui where a colour is written (tests/unit/colours.test.js checks it).

/** Ink and sheet of the printed report (report-html.js). */
export const INK = Object.freeze({ ink: '#000000', ink2: '#444444', ink3: '#777777', paper: '#ffffff' });

/** Room fills on paper, by room kind (type "room") or by type; the report legend uses the same colours. */
export const ROOM_FILL = Object.freeze({
  bed: '#dbe8f6', living: '#f5ead2', majlis: '#f2dfcc', dining: '#f0e4cc', kitchen: '#e1f0d9', office: '#e5e1f3', bath: '#d3ecef',
  corridor: '#ecece6', lobby: '#ebe8de', service: '#e6e1d8', garage: '#e0e0e0', stairs: '#e8d9c2', other: '#efefef',
});
export const TYPE_FILL = Object.freeze({ stairs: '#e8d9c2', shaft: '#cde6f5', open: '#dcefd0', terrace: '#f3e7d3', void: '#ffffff' });
export const paperFill = (r) => (r.type === 'room' ? ROOM_FILL[r.kind] || ROOM_FILL.other : TYPE_FILL[r.type] || ROOM_FILL.other);

/** Values of the drawing tokens for the plan on paper: the plan's own screen rules are copied into the sheet and read
 *  these instead of the skin's (views/exports.js). */
export const PLAN_TOKENS = Object.freeze({
  canvas: '#ffffff', surface: '#ffffff', ink: '#141c24', 'ink-2': '#3d4955', 'ink-3': '#56616d', line: '#cdd3d9', 'line-strong': '#8e98a2',
  wall: '#18212a', 'wall-int': '#3b4652', party: '#6b3a12', fence: '#6b7480', win: '#0f5e86', 'win-fill': '#e2edf3', hatch: '#a9b2bb',
  street: '#eef0f2', accent: '#0f5e86', verify: '#b3261e', 'verify-soft': '#fbe9e7', pick: '#a3124f', 'grid-minor': '#ffffff', 'grid-major': '#ffffff',
});
export const PAPER_FONT = "'HP Cairo', 'Segoe UI', Tahoma, sans-serif";
export const planTokensCss = (sel) => `${sel}{${Object.entries(PLAN_TOKENS).map(([k, v]) => `--${k}:${v}`).join(';')};--font-ui:${PAPER_FONT};--font-num:${PAPER_FONT}}\n`;

/** Background put under a photo before it is turned into JPEG (a JPEG has no transparency). Not a look colour. */
export const PHOTO_MATTE = '#ffffff';
/** The electrical drawing set (src/ui/print/elec-set.js): ink, the point groups (as the points plan) and a colour per circuit route. */
export const ELEC_PAPER = Object.freeze({ ink: '#000000', ink2: '#444444', ink9: '#222222', rule: '#999999', paper: '#ffffff',
  light: '#b26a00', power: '#1f5fbf', load: '#b3261e', data: '#2e7d32',
  routes: Object.freeze(['#1f5fbf', '#b3261e', '#2e7d32', '#b26a00', '#6a1b9a', '#00838f', '#5d4037', '#c2185b']) });
