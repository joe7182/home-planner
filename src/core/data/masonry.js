// Masonry systems for the quantities (unit size, wall thicknesses, joint, hollow units, mortar mix), copied from the
// presets of old tools A and B (identical in both). They are common product sizes, but A and B cite no source:
// status 'estimate'. Names: i18n 'masonry.<id>'. Lengths in metres.
const P = (uL, uH, uW, tExt, tInt, joint, hollow, mixM) => ({ q: { uL: uL / 100, uH: uH / 100, uW: uW / 100, tExt: tExt / 100, tInt: tInt / 100, joint: joint / 100, hollow, mixM } });
export const MASONRY = {
  iraq: P(24, 7.5, 11.5, 24, 12, 1, false, 3),
  gulf: P(40, 20, 20, 20, 10, 1, true, 4),
  gulf15: P(40, 20, 15, 15, 10, 1, true, 4),
  aac: P(60, 20, 20, 20, 10, 0.3, false, 4),
  red: P(25, 6, 12, 25, 12, 1, false, 3),
};
export const MASONRY_SOURCE = 'presets of old tools A and B (PRESETS), common product sizes, no source cited';
