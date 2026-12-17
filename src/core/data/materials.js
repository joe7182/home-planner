// Layer library: thermal properties of the materials used in the Iraqi/Gulf constructions.
// Every value was read in its source (docs/sources/materials-research.md; spot-checked again for Phase 1 by reading the
// page images of S1 Table 1, the BR 443 text, and the EnergyPlus ASHRAE file).
//  S1 = Al-Doury, Hasan, Mohammed, Al-Jawad, "Thermal Conductivity of Building Materials in Iraq", Tikrit J. Eng. Sci.
//       28(4):37-49 (2021), Table 1 pp. 40-41 (measured on Iraqi samples)
//  S2 = BRE BR 443 (2019) "Conventions for U-value calculations", specific heat list (cp = 840 brick/concrete/stone and
//       gypsum/plasters/renders) and surface resistances (from BS EN ISO 6946)
//  S4 = EnergyPlus dataset ASHRAE_2005_HOF_Materials.idf (reproduces ASHRAE HOF 2005 Ch. 25 Table 4 / Ch. 30 Table 19)
// status per property: 'referenced' (value read in the source) or 'estimate'.

const M = (name, lambda, rho, c, src, extra = {}) => ({ name, lambda, rho, c, src, ...extra });

export const MATERIALS = {
  brickSolid: M('طابوق طيني صلد', 0.54, 1460, 840, { lambda: 'S1 Table 1 p.40 الطابوق الصلد', rho: 'S1 Table 1 p.40', c: 'S2 cp list: brick, concrete and stone 840' }),
  thermostone: M('ثرمستون (AAC)', 0.21, 760, 900, { lambda: 'S1 Table 1 p.40 الثرمستون', rho: 'S1 Table 1 p.40', c: 'S4 "Foam concretes and cellular concretes - 640 kg/m3" c = 900 (no Iraqi c found)' }),
  blockHollow20: M('بلوك خرساني مجوّف 20 سم (طبقة مكافئة)', 1.11, 800, 920, { lambda: 'S4 M05 200mm concrete block (effective)', rho: 'S4 M05', c: 'S4 M05' },
    { conflict: 'S1 Table 1 p.40 gives R = 0.72 m²K/W for a 20 cm Iraqi hollow concrete block; S4 M05 gives 0.203/1.11 = 0.18; CMHA TEK 6-2C gives 0.20–0.30 (block only). Not resolved: see docs/to-verify.md', thickness: 0.2032 }),
  mortarCement: M('لبخ / مونة سمنت ورمل 1:3', 0.99, 2020, 840, { lambda: 'S1 Table 1 p.41 مونة السمنت والرمل 3:1', rho: 'S1 Table 1 p.41', c: 'S2 cp list: plasters and renders 840' }),
  gypsum: M('جص عادي', 0.36, 980, 840, { lambda: 'S1 Table 1 p.40 جص عادي', rho: 'S1 Table 1 p.40', c: 'S2 cp list: gypsum, plasters 840' }),
  concreteRC: M('خرسانة مسلحة', 2.3, 2300, 840, { lambda: 'S2 "Reinforced concrete (1% steel) λ = 2.30" (BR 443 / ISO 10456)', rho: 'S3 Approved Document L1 Table A19 (1 % steel, 2300)', c: 'S2 cp list 840' },
    { note: 'S1 measured plain concrete 1:2:4 at λ 1.49, ρ 2300 (Table 1 p.41); reinforced slabs use the BR 443 value' }),
  roofSoil: M('تراب التسطيح (تربة التهوير)', 0.25, 1450, 840, { lambda: 'S1 Table 1 p.41 تربة التهوير', rho: 'S1 Table 1 p.41', c: 'ESTIMATE: no source found for dry roof soil; 840 used (same as S2 masonry)' }, { cStatus: 'estimate' }),
  tileMosaic: M('كاشي موزائيك', 0.93, 2230, 840, { lambda: 'S1 Table 1 p.41 كاشي موزائيك (Table 2 p.43 of the same paper says 2.02)', rho: 'S1 Table 1 p.41', c: 'S2 cp list: stone 840' }),
  eps: M('بوليسترين مدد EPS 24 كغم/م³', 0.035, 24, 1210, { lambda: 'S4 "Expanded polystyrene - molded beads - 24kg/m3" 0.035', rho: 'S4 same entry, 24 kg/m³', c: 'S4 same entry, 1210' }),
};

/** Status of one property of a material: 'estimate' only where flagged. */
export const propStatus = (m, prop) => (prop === 'c' && m.cStatus === 'estimate' ? 'estimate' : 'referenced');

/** Surface resistances, BS EN ISO 6946 via S2 (BR 443 §: "Horizontal 0.13/0.04, Upwards 0.10/0.04, Downwards 0.17/0.04"). */
export const SURFACE = {
  wall: { Rsi: 0.13, Rse: 0.04, src: 'BS EN ISO 6946 as given in BR 443 (2019): heat flow horizontal' },
  roofSummer: { Rsi: 0.17, Rse: 0.04, src: 'BS EN ISO 6946 as given in BR 443 (2019): heat flow downwards (roof in summer: heat flows down into the room)' },
};

const L = (mat, d) => ({ mat, d, ...pick(MATERIALS[mat]) });
const pick = (m) => ({ lambda: m.lambda, rho: m.rho, c: m.c });

/** Constructions, layers outside → inside. Plaster thicknesses 12 mm as in A (design-rule). */
export const CONSTRUCTIONS = {
  brick24: { name: 'طابوق 24 سم ملبوخ', kind: 'wall', layers: [L('mortarCement', 0.012), L('brickSolid', 0.24), L('gypsum', 0.012)] },
  block20: { name: 'بلوك مجوّف 20 سم ملبوخ', kind: 'wall', layers: [L('mortarCement', 0.012), L('blockHollow20', 0.2032), L('gypsum', 0.012)] },
  thermostone20: { name: 'ثرمستون 20 سم ملبوخ', kind: 'wall', layers: [L('mortarCement', 0.012), L('thermostone', 0.20), L('gypsum', 0.012)] },
  brick12int: { name: 'طابوق 12 سم داخلي (جص على الوجهين)', kind: 'interior', layers: [L('gypsum', 0.012), L('brickSolid', 0.12), L('gypsum', 0.012)] },
  roofBare: { name: 'بلاطة 15 سم فقط', kind: 'roof', layers: [L('concreteRC', 0.15), L('gypsum', 0.012)] },
  roofTrad: { name: 'كاشي + مونة + تراب 10 سم + بلاطة 15 سم', kind: 'roof', layers: [L('tileMosaic', 0.025), L('mortarCement', 0.03), L('roofSoil', 0.10), L('concreteRC', 0.15), L('gypsum', 0.012)] },
  roofTradEps5: { name: 'التقليدي + EPS 5 سم', kind: 'roof', layers: [L('tileMosaic', 0.025), L('mortarCement', 0.03), L('roofSoil', 0.10), L('eps', 0.05), L('concreteRC', 0.15), L('gypsum', 0.012)] },
  roofTradEps10: { name: 'التقليدي + EPS 10 سم', kind: 'roof', layers: [L('tileMosaic', 0.025), L('mortarCement', 0.03), L('roofSoil', 0.10), L('eps', 0.10), L('concreteRC', 0.15), L('gypsum', 0.012)] },
};

export const surfaceFor = (con) => (con.kind === 'roof' ? SURFACE.roofSummer : SURFACE.wall);

/** A's old single-number values (lag h, decrement), for the comparison test only. */
export const A_OLD = {
  brick24: { lag: 7, df: 0.35, aKey: 'WALLS.iraq "طابوق طيني 24 سم"' },
  block20: { lag: 5, df: 0.5, aKey: 'WALLS.gulf "بلوك مجوّف 20 سم"' },
  thermostone20: { lag: 7, df: 0.3, aKey: 'WALLS.aac "ثرمستون 20 سم"' },
  roofBare: { lag: 4.5, df: 0.55, aKey: 'ROOFS.bare' },
  roofTrad: { lag: 7, df: 0.35, aKey: 'ROOFS.trad' },
  roofTradEps5: { lag: 8, df: 0.2, aKey: 'ROOFS.eps5' },
  roofTradEps10: { lag: 9, df: 0.15, aKey: 'ROOFS.eps10' },
};
