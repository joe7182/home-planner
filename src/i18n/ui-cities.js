// City names (site.city.<id>) for every place in src/core/data/cities.js: the 18 Iraqi governorates by their capital
// (the governorate is added in brackets where its name differs from the city) and the Gulf cities. AR and EN have the
// same keys (checked by tests/unit/i18n.test.js).
const AR_NAMES = {
  'IQ-BGW': 'بغداد', 'IQ-BSR': 'البصرة', 'IQ-MSL': 'الموصل (نينوى)', 'IQ-EBL': 'أربيل', 'IQ-NJF': 'النجف', 'IQ-ISU': 'السليمانية',
  'IQ-DHK': 'دهوك', 'IQ-KIK': 'كركوك', 'IQ-BQB': 'بعقوبة (ديالى)', 'IQ-RMD': 'الرمادي (الأنبار)', 'IQ-HLA': 'الحلة (بابل)',
  'IQ-KRB': 'كربلاء', 'IQ-DIW': 'الديوانية (القادسية)', 'IQ-SMW': 'السماوة (المثنى)', 'IQ-NSR': 'الناصرية (ذي قار)',
  'IQ-AMR': 'العمارة (ميسان)', 'IQ-KUT': 'الكوت (واسط)', 'IQ-TKT': 'تكريت (صلاح الدين)',
  'SA-RUH': 'الرياض', 'SA-JED': 'جدة', 'SA-DMM': 'الدمام', 'SA-MKK': 'مكة المكرمة', 'SA-MED': 'المدينة المنورة', 'SA-AHB': 'أبها',
  'SA-TUU': 'تبوك', 'SA-HOF': 'الهفوف (الأحساء)',
  'AE-DXB': 'دبي', 'AE-AUH': 'أبوظبي', 'AE-SHJ': 'الشارقة', 'AE-AAN': 'العين',
  'QA-DOH': 'الدوحة', 'KW-KWI': 'الكويت', 'KW-JHR': 'الجهراء', 'BH-MNM': 'المنامة',
  'OM-MCT': 'مسقط', 'OM-SLL': 'صلالة', 'OM-OHS': 'صحار',
};
const EN_NAMES = {
  'IQ-BGW': 'Baghdad', 'IQ-BSR': 'Basra', 'IQ-MSL': 'Mosul (Nineveh)', 'IQ-EBL': 'Erbil', 'IQ-NJF': 'Najaf', 'IQ-ISU': 'Sulaymaniyah',
  'IQ-DHK': 'Duhok', 'IQ-KIK': 'Kirkuk', 'IQ-BQB': 'Baqubah (Diyala)', 'IQ-RMD': 'Ramadi (Anbar)', 'IQ-HLA': 'Hillah (Babil)',
  'IQ-KRB': 'Karbala', 'IQ-DIW': 'Diwaniyah (Qadisiyyah)', 'IQ-SMW': 'Samawah (Muthanna)', 'IQ-NSR': 'Nasiriyah (Dhi Qar)',
  'IQ-AMR': 'Amarah (Maysan)', 'IQ-KUT': 'Kut (Wasit)', 'IQ-TKT': 'Tikrit (Salahuddin)',
  'SA-RUH': 'Riyadh', 'SA-JED': 'Jeddah', 'SA-DMM': 'Dammam', 'SA-MKK': 'Mecca', 'SA-MED': 'Medina', 'SA-AHB': 'Abha',
  'SA-TUU': 'Tabuk', 'SA-HOF': 'Hofuf (Al-Ahsa)',
  'AE-DXB': 'Dubai', 'AE-AUH': 'Abu Dhabi', 'AE-SHJ': 'Sharjah', 'AE-AAN': 'Al Ain',
  'QA-DOH': 'Doha', 'KW-KWI': 'Kuwait City', 'KW-JHR': 'Al Jahra', 'BH-MNM': 'Manama',
  'OM-MCT': 'Muscat', 'OM-SLL': 'Salalah', 'OM-OHS': 'Sohar',
};
const pre = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => ['site.city.' + k, v]));
export const AR = pre(AR_NAMES);
export const EN = pre(EN_NAMES);
