// Registry rows for simple mode (three questions → generated plan → headline answers). Same row shape as registry.js:
// { value, unit, status, source, min?, max? }. Only the limits the code did not already have: the smallest plot is NOT
// here, it is the generator's own small-site check (gen.layout smallSiteW × smallSiteD on the buildable rectangle after
// the pattern's setbacks and front garden), and the city list is src/core/data/cities.js.
// Each row's value is the upper limit of the answer; min/max are the allowed range of the answer (and of an override).
const R = (value, unit, status, source, extra = {}) => ({ value, unit, status, source, ...extra });

export const SIMPLE_ROWS = {
  'simple.landMax': R(200, 'm', 'design-rule',
    'Simple mode: largest plot width or depth accepted (answers 0 < W, D ≤ this value). Same input guard as the Plot tab land form (B land form limit 200 m); an input guard of this tool, not a reference value. The smallest plot is the generator\'s own small-site check, not this row',
    { min: 0, max: 200 }),
  'simple.bedrooms': R(8, 'count', 'design-rule',
    'Simple mode: most bedrooms accepted (whole numbers 1 to this value). Same input guard as the Plot tab land form (B form limit 1–8 bedrooms); the generator has no limit of its own, and more bedrooms than the plot holds give generator warnings, not an error',
    { min: 1, max: 8 }),
};
