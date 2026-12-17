// Tell the three file formats apart. A and B both write "version":3 (plan §2.1).
const A_TOP = ['party', 'front', 'fenceFront', 'fenceSide', 'style', 'loads'];
const A_ROOM = ['use', 'cond', 'occ', 'eq'];
const B_ROOM = ['kind', 'poly', 'stair', 'fromStair'];

/** @returns {{format:'v4'|'A'|'B'|'common', markersA:string[], markersB:string[]}} */
export function detectFormat(d) {
  if (d && d.format === 'home-planner' && d.schemaVersion >= 4) return { format: 'v4', markersA: [], markersB: [] };
  const A = new Set(), B = new Set();
  for (const k of A_TOP) if (d[k] !== undefined) A.add(k);
  if (d.site !== undefined) B.add('site');
  for (const F of d.floors || []) {
    if (F.underlay !== undefined) B.add('underlay');
    for (const r of F.rooms || []) {
      for (const k of A_ROOM) if (r[k] !== undefined) A.add('room.' + k);
      if (r.type === 'open') A.add('type:open');
      for (const k of B_ROOM) if (r[k] !== undefined) B.add('room.' + k);
      if (['part', 'terrace', 'void'].includes(r.type)) B.add('type:' + r.type);
    }
    for (const o of F.openings || []) {
      if (o.type === 'opening') A.add('opening:opening');
      if (o.edge !== undefined) B.add('opening.edge');
      if (o.part !== undefined) A.add('opening.part');
    }
  }
  const markersA = [...A].sort(), markersB = [...B].sort();
  const format = markersB.length ? 'B' : markersA.length ? 'A' : 'common';
  return { format, markersA, markersB };
}
