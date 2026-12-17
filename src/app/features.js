// Build switches, in one place.
// GENERATOR: the automatic plan drawing by rule (the three questions of simple mode and the auto layout of the Plot tab).
// Off for the release, by the user's decision: "it is not 100% accurate". The plan comes from a photo of the owner's or the
// engineer's drawing (read by Claude, checked by the user), from drawing by hand, or from a saved project file.
// The code and its tests stay: `node build/build.mjs --generator` makes a build with it on, and the core (src/core/calc,
// src/core/simple) does not read this switch, so its unit tests run as before. The build sets __HP_GENERATOR__ (esbuild
// define); anywhere else (node) the switch is off.
/* global __HP_GENERATOR__ */
// The views read __HP_GENERATOR__ itself (src/ui/views/simple.js, site.js): esbuild replaces it with false or true in
// each place, and the release build (syntax minify) then drops the switched-off code and the generator modules it
// alone uses. An imported constant would keep them: esbuild does not carry constants across modules. Outside the
// build (node) the global is set here, off.
if (typeof __HP_GENERATOR__ === 'undefined') globalThis.__HP_GENERATOR__ = false;
export const GENERATOR = __HP_GENERATOR__ === true;

/** Values-tab rows that only the generator reads (hidden there when it is off): its own rows (gen.*), the simple-mode
 *  question limits (simple.*) and the starting plot answers (site.defaults). The minimum room sizes (site.mins.*) stay:
 *  the plan check uses them. */
export const generatorOnlyRow = (key) => /^(gen|simple)\./.test(key) || key === 'site.defaults';
