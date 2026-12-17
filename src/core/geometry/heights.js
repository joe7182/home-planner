// Heights per floor (Model and drawings, Phase 1). A floor may carry its own wall height `h`: the clear height from
// its floor surface to its ceiling, which is what its walls, its air volume and its stair rise use. A floor without
// it takes the project's wallH, so plans made before keep every number. The storey pitch of floor i is h_i + slab
// (the slab that carries the floor above, or the roof).

/** Wall height of floor fi (m). */
export function floorH(project, fi) {
  const f = project.floors && project.floors[fi]; const h = f && f.h;
  return typeof h === 'number' && h > 0 ? h : project.wallH;
}

/** Bottom of floor fi's slab above ground (m): the sum of the storey pitches below it (0 for the ground floor). */
export function floorBase(project, fi, slab) {
  let z = 0; for (let j = 0; j < fi; j++) z += floorH(project, j) + slab; return z;
}

/** Top of the house (m): the roof slab's top over the highest floor. */
export const houseTop = (project, slab) => floorBase(project, project.floors.length, slab);

/** Does any floor carry its own height? (the results then name the height per floor) */
export const hasFloorHeights = (project) => (project.floors || []).some((f) => typeof f.h === 'number' && f.h > 0 && f.h !== project.wallH);

// A window that rises through the floor above (a stair or hall glass of two storeys, `rise: 2`) may be as tall as its
// own wall, the slab and the wall above. Where the slab thickness is not known (the import and the plan check), the
// test allows SLAB_ALLOW: it only decides whether the glass fits, the geometry uses the real slab.
export const SLAB_ALLOW = 0.3;

/** Tallest a rise-2 opening on floor fi may be (m), or null when there is no floor above. */
export function tallLimit(project, fi, slab = SLAB_ALLOW) {
  if (!project.floors || fi + 1 >= project.floors.length) return null;
  return floorH(project, fi) + slab + floorH(project, fi + 1);
}
