// Number formatting for messages. B's format (`f`): en-US grouping, fixed decimals. The value is first cleaned of
// floating-point noise (1e-9): B multiplied w × h of its rectangles (2.3 × 0.5 = 1.15 → "1.2"); v3's polygon formula
// can give 1.1499999999999997 → "1.1" for the same room.
export const fmt = (v, d = 1) => (Math.round(v * 1e9) / 1e9).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
