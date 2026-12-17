// Words that name assumption keys made from data rows (src/i18n/asm-name.js): the property, the material, the city
// value, the country. Phase 6b: no registry key may reach the screen.
const MAT_AR = { brickSolid: 'الطابوق الطيني الصلد', thermostone: 'الثرمستون', blockHollow20: 'البلوك المجوّف 20 سم', mortarCement: 'مونة السمنت والرمل', gypsum: 'الجص', concreteRC: 'الخرسانة المسلحة', roofSoil: 'تراب السطح', tileMosaic: 'الكاشي الموزائيك', eps: 'عازل EPS' };
const MAT_EN = { brickSolid: 'solid clay brick', thermostone: 'Thermostone (AAC)', blockHollow20: 'hollow concrete block 20 cm', mortarCement: 'cement-sand mortar', gypsum: 'gypsum plaster', concreteRC: 'reinforced concrete', roofSoil: 'roof soil fill', tileMosaic: 'mosaic tile', eps: 'EPS insulation' };
const PROP_AR = { lambda: 'الموصلية الحرارية λ', rho: 'الكثافة ρ', c: 'الحرارة النوعية c', R: 'المقاومة الحرارية R', U: 'معامل انتقال الحرارة U', shgc: 'معامل اكتساب حرارة الشمس SHGC', vlt: 'نفاذية الضوء VLT', iac: 'معامل التظليل الداخلي IAC' };
const PROP_EN = { lambda: 'thermal conductivity λ', rho: 'density ρ', c: 'specific heat c', R: 'thermal resistance R', U: 'heat transfer coefficient U', shgc: 'solar heat gain coefficient SHGC', vlt: 'visible light transmittance VLT', iac: 'interior attenuation coefficient IAC' };
const CITY_AR = { Tdb: 'درجة الحرارة التصميمية الجافة (0.4 ٪)', DR: 'المدى اليومي لدرجة الحرارة', WB: 'درجة الحرارة الرطبة المصاحبة', lat: 'خط العرض', lon: 'خط الطول', tz: 'المنطقة الزمنية', 'pvgis.Hi_day': 'الإشعاع الشمسي اليومي على اللوح (PVGIS)' };
const CITY_EN = { Tdb: 'design dry-bulb temperature (0.4 %)', DR: 'daily temperature range', WB: 'coincident wet-bulb temperature', lat: 'latitude', lon: 'longitude', tz: 'time zone', 'pvgis.Hi_day': 'daily solar irradiation on the panel (PVGIS)' };
const COUNTRY_AR = { IQ: 'العراق', SA: 'السعودية', AE: 'الإمارات', QA: 'قطر', KW: 'الكويت', BH: 'البحرين', OM: 'عُمان' };
const COUNTRY_EN = { IQ: 'Iraq', SA: 'Saudi Arabia', AE: 'UAE', QA: 'Qatar', KW: 'Kuwait', BH: 'Bahrain', OM: 'Oman' };
const SURF_AR = { wall: 'مقاومة سطحي الجدار (الداخلي والخارجي)', roofSummer: 'مقاومة سطحي السقف صيفاً (الداخلي والخارجي)' };
const SURF_EN = { wall: 'wall surface resistances (inside and outside)', roofSummer: 'roof surface resistances in summer (inside and outside)' };
const MAS_AR = { plasterMm: 'سمك اللبخ', plasterMix: 'خلطة اللبخ (سمنت:رمل)', slabFromRoof: 'سمك بلاطة السقف من تركيبته' };
const MAS_EN = { plasterMm: 'plaster thickness', plasterMix: 'plaster mix (cement:sand)', slabFromRoof: 'roof slab thickness from its build-up' };
const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + k, v]));

export const AR = {
  ...pre('asmp.mat.', MAT_AR), ...pre('asmp.prop.', PROP_AR), ...pre('asmp.city.', CITY_AR), ...pre('asmp.country.', COUNTRY_AR),
  ...pre('asmp.surface.', SURF_AR), ...pre('asmp.masonry.', MAS_AR), ...pre('asmp.design.', CITY_AR),
  'asmp.join': (p) => `${p.what} — ${p.of}`,
  'asmp.masonryUnit': (p) => `أبعاد الوحدة وعددها في المتر المربع: ${p.name}`,
  'asmp.supplyVoltage': (p) => `جهد الكهرباء في ${p.country}`,
};
export const EN = {
  ...pre('asmp.mat.', MAT_EN), ...pre('asmp.prop.', PROP_EN), ...pre('asmp.city.', CITY_EN), ...pre('asmp.country.', COUNTRY_EN),
  ...pre('asmp.surface.', SURF_EN), ...pre('asmp.masonry.', MAS_EN), ...pre('asmp.design.', CITY_EN),
  'asmp.join': (p) => `${p.what} — ${p.of}`,
  'asmp.masonryUnit': (p) => `unit size and units per m²: ${p.name}`,
  'asmp.supplyVoltage': (p) => `supply voltage in ${p.country}`,
};
