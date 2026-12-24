export const KARACHI_CENTER = [24.8607, 67.0011]
export const KARACHI_ZOOM = 12

export const KARACHI_BOUNDS = {
  minLat: 24.65,
  maxLat: 25.25,
  minLng: 66.65,
  maxLng: 67.55
}

export const REPORT_TYPES = [
  { value: 'leak', label: 'Leak', photoRequired: true },
  { value: 'flooded_street', label: 'Flooded street', photoRequired: true },
  { value: 'sewage_overflow', label: 'Sewage overflow', photoRequired: false },
  { value: 'no_water', label: 'No water', photoRequired: false }
]

export const REPORT_TYPE_MAP = Object.fromEntries(
  REPORT_TYPES.map((item) => [item.value, item])
)

export const REPORT_STATUSES = [
  { value: 'new', label: 'New', color: '#FF6B63' },
  { value: 'in_progress', label: 'In progress', color: '#FF8C42' },
  { value: 'fixed', label: 'Fixed', color: '#4ADE80' }
]

export const REPORT_STATUS_MAP = Object.fromEntries(
  REPORT_STATUSES.map((item) => [item.value, item])
)

export const URGENCY_LABELS = {
  pending: 'Rating urgency...',
  low: 'Low urgency',
  medium: 'Medium urgency',
  high: 'High urgency',
  critical: 'Critical urgency'
}

export const TANKER_SIZES = [
  { value: 1000, label: '1000 gal' },
  { value: 2000, label: '2000 gal' },
  { value: 4000, label: '4000 gal' }
]

export const KARACHI_TOWNS = [
  'Clifton',
  'DHA',
  'Saddar',
  'PECHS',
  'Bahadurabad',
  'Gulshan-e-Iqbal',
  'Gulistan-e-Jauhar',
  'North Nazimabad',
  'Nazimabad',
  'Federal B Area',
  'Malir',
  'Korangi',
  'Landhi',
  'Lyari',
  'Orangi Town',
  'SITE',
  'Surjani Town',
  'Scheme 33'
]

export const STORAGE_BUCKET = 'report-photos'
export const TANKER_TICKET_STORAGE_KEY = 'paani_alert_tanker_ticket_id'
export const CONFIRMED_STORAGE_KEY = 'paani_alert_confirmed_reports'
export const LANG_STORAGE_KEY = 'paani_alert_lang'

export const UI_TEXT = {
  en: {
    brand: 'AabRadar',
    tagline: 'Connecting Communities. Tracking Water.',
    heroTitle: 'Karachi water issues, tracked live',
    heroSubtitle: 'See leaks, flooded streets, and repair progress across the city.',
    ctaReport: 'Report a problem',
    ctaTanker: 'Request a tanker',
    checkFloods: 'Check nearby floods',
    checkingFloods: 'Checking location...',
    countNew: 'New',
    countProgress: 'In progress',
    countFixed: 'Fixed',
    filterAll: 'All',
    legendNew: 'Red: New',
    legendProgress: 'Amber: In progress',
    legendFixed: 'Green: Fixed',
    navMap: 'Map',
    navReport: 'Report',
    navTanker: 'Tanker',
    navCrew: 'Crew',
    reportTitle: 'Report a problem',
    reportSubtitle: 'Add a photo and drop a pin on the map so crews can respond fast.',
    tankerTitle: 'Request a tanker',
    tankerSubtitle: 'Join the fair oldest-first queue for your town and track your spot live.',
    crewTitle: 'Crew dispatch',
    crewSubtitle: 'Update report statuses and mark the next waiting tanker delivered.',
    floodWarnPrefix: 'Avoid this street',
    floodWarnAction: 'View on map',
    floodClear: 'No high or critical flooded streets within 1 km of your location.',
    confirmBtn: 'I see this too',
    confirmedBtn: 'Confirmed',
    langToggleLabel: 'اردو'
  },
  ur: {
    brand: 'آب ریڈار',
    tagline: 'کمیونٹی کو جوڑنا، پانی کی نگرانی۔',
    heroTitle: 'کراچی کے پانی کے مسائل، براہ راست نقشے پر',
    heroSubtitle: 'لیک، زیرِ آب سڑکیں اور مرمت کی پیش رفت دیکھیں۔',
    ctaReport: 'مسئلہ رپورٹ کریں',
    ctaTanker: 'ٹینکر منگوائیں',
    checkFloods: 'قریبی سیلاب چیک کریں',
    checkingFloods: 'مقام چیک ہو رہا ہے...',
    countNew: 'نئے',
    countProgress: 'کام جاری',
    countFixed: 'حل شدہ',
    filterAll: 'سب',
    legendNew: 'سرخ: نئے',
    legendProgress: 'پیلا: کام جاری',
    legendFixed: 'سبز: حل شدہ',
    navMap: 'نقشہ',
    navReport: 'رپورٹ',
    navTanker: 'ٹینکر',
    navCrew: 'عملہ',
    reportTitle: 'مسئلہ رپورٹ کریں',
    reportSubtitle: 'تصویر شامل کریں اور نقشے پر مقام منتخب کریں تاکہ عملہ فوراً پہنچ سکے۔',
    tankerTitle: 'ٹینکر منگوائیں',
    tankerSubtitle: 'اپنے علاقے کی قطار میں شامل ہوں اور اپنا نمبر لائیو دیکھیں۔',
    crewTitle: 'عملے کا ڈیش بورڈ',
    crewSubtitle: 'رپورٹس کا اسٹیٹس بدلیں اور اگلا ٹینکر ڈیلیور کریں۔',
    floodWarnPrefix: 'اس سڑک سے بچیں',
    floodWarnAction: 'نقشے پر دیکھیں',
    floodClear: 'آپ کے 1 کلومیٹر کے اندر کوئی شدید زیرِ آب سڑک نہیں ہے۔',
    confirmBtn: 'میں نے بھی دیکھا',
    confirmedBtn: 'تصدیق شدہ',
    langToggleLabel: 'EN'
  }
}

