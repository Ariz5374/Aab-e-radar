import { LANG_STORAGE_KEY } from './config.js'

const DICT = {
  en: {
    aboutBtn: 'About',
    aboutTitle: 'About AabRadar',
    aboutProblem: 'Water problems often go unreported, and streets flood before anyone is warned.',
    aboutStepReport: 'Report a leak or flooded street with a photo and location.',
    aboutStepTrack: 'Track every report on the map: new, in progress or fixed.',
    aboutStepTanker: 'Request a water tanker and see your place in the queue.',
    aboutAi: 'Gemini rates how urgent a photo looks. It can be wrong.',
    brand: 'AabRadar',
    brandAab: 'Aab',
    brandRadar: 'Radar',
    tagline: 'Connecting Communities. Tracking Water.',
    pageTitle: 'AabRadar — Connecting Communities. Tracking Water.',
    heroTitle: 'Karachi water issues, tracked live',
    heroSubtitle: 'See leaks, flooded streets, and repair progress across the city.',
    ctaReport: 'Report a problem',
    ctaTanker: 'Request a tanker',
    checkFloods: 'Check nearby floods',
    checkingFloods: 'Checking your location...',
    checkMapCenter: 'Check at map center',
    gpsDeniedNearby: 'GPS unavailable. Pan the map over a street and tap "Check at map center".',
    gpsUnsupportedNearby: 'GPS is not supported here. Tap "Check at map center" instead.',
    floodWarnPrefix: 'Avoid this street',
    floodWarnAction: 'View on map',
    floodWarnBody: (urgency, dist) => `${urgency} flooded street ${dist} away.`,
    floodClear: (dist) =>
      dist
        ? `No high or critical flooded streets within 1 km. Nearest is ${dist} away.`
        : 'No unfixed high or critical flooded streets reported right now.',
    countNew: 'New',
    countProgress: 'In progress',
    countFixed: 'Fixed',
    filterAll: 'All',
    legendNew: 'Red: New',
    legendProgress: 'Amber: In progress',
    legendFixed: 'Green: Fixed',
    findMe: 'Find me',
    findingMe: 'Locating...',
    showAllKarachi: 'Show all Karachi',
    closeDetail: 'Close',
    backToSummary: 'Back',
    statusTimeline: 'Status timeline',
    youAreHere: 'You are here',
    gpsDeniedMap: 'GPS unavailable. Allow location access or explore Karachi on the map.',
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
    confirmBtn: 'I see this too',
    confirmedBtn: 'Confirmed',
    saving: 'Saving...',
    langToggleLabel: 'اردو',
    demoData: 'Demo data',
    awaitingReview: 'Awaiting review',
    statusPrefix: 'Status',
    assessmentPrefix: 'Assessment',
    photoCheckYes: 'Photo check: Water problem visible',
    photoCheckNo: 'Photo check: No clear water problem visible',
    photoUnavailable: 'Photo unavailable',
    loadingReports: 'Loading Karachi reports...',
    noReportsYet: 'No reports yet. Tap "Report a problem" to submit the first one.',
    noReportsMatch: 'No reports match this status filter.',
    showingReports: (shown, total, demoCount) =>
      `Showing ${shown} of ${total} reports${demoCount > 0 ? ` (${demoCount} labeled demo data)` : ''}.`,
    // Types
    type_leak: 'Leak',
    type_flooded_street: 'Flooded street',
    type_sewage_overflow: 'Sewage overflow',
    type_no_water: 'No water',
    // Statuses
    status_new: 'New',
    status_in_progress: 'In progress',
    status_fixed: 'Fixed',
    // Urgency
    urgency_pending: 'Rating urgency...',
    urgency_low: 'Low urgency',
    urgency_medium: 'Medium urgency',
    urgency_high: 'High urgency',
    urgency_critical: 'Critical urgency',
    // Report Form
    problemType: 'Problem type',
    photoRequiredNote: 'Photo required',
    photoOptionalNote: 'Photo optional',
    photoLabelRequired: (typeLabel) => `Photo (required for ${typeLabel})`,
    photoLabelOptional: (typeLabel) => `Photo (optional for ${typeLabel})`,
    photoHint: 'Take a photo or choose from gallery. Compressed automatically to max 1280px JPEG.',
    removePhoto: 'Remove photo',
    compressingPhoto: 'Compressing photo...',
    locationLabel: 'Location',
    useMyLocation: 'Use my location',
    findingLocation: 'Finding location...',
    locPrompt: 'Tap "Use my location" or tap anywhere on the map to drop a pin.',
    locFound: 'Location found. Drag the pin or tap the map to adjust.',
    locPinned: 'Pin placed from map. Drag to fine-tune.',
    locAdjusted: 'Pin adjusted. Ready to submit.',
    locDenied: 'GPS access was denied. Tap anywhere on the map to drop your pin.',
    locOutside: 'Please pick a location inside Karachi.',
    descLabel: 'Short description',
    descPlaceholder: 'Describe what you see (e.g., water pooling near bus stop, broken pipe).',
    submitReport: 'Submit report',
    uploadingPhoto: 'Uploading photo...',
    savingReport: 'Saving report...',
    reportSuccessTitle: 'Report submitted successfully.',
    reportSuccessBody: 'Your pin is now live on the Karachi map with status New.',
    ratingUrgency: 'Rating urgency...',
    awaitingReviewSaved: 'Urgency: Awaiting review (report saved safely).',
    reportAnother: 'Report another',
    // Tanker Form
    fullName: 'Full name',
    namePlaceholder: 'Your name (kept private for crew dispatch only)',
    phoneLabel: 'Phone number',
    phoneHint: 'Your name and phone are never shown publicly.',
    townLabel: 'Karachi town',
    selectTown: 'Select your town',
    sizeLabel: 'Tanker size',
    joinQueue: 'Join tanker queue',
    submittingRequest: 'Submitting request...',
    refreshPosition: 'Refresh position',
    refreshing: 'Refreshing...',
    requestAnotherTanker: 'Request another tanker',
    checkingSavedTicket: 'Checking saved tanker ticket...',
    tankerDeliveredTitle: 'Tanker delivered',
    tankerCompletedFor: (town) => `Completed for ${town}`,
    tankerQueueHeadline: (pos, town) => `You are #${pos} in the queue for ${town}`,
    tankerAutoRefresh: 'Position refreshes automatically every 5 seconds.',
    tankerDeliveredHint: 'Need another delivery? Tap "Request another tanker" below.',
    tankerMeta: (ref, size, total, town, isDemo) =>
      `Ticket ${ref} · ${size} gal · ${total} waiting in ${town}${isDemo ? ' · Demo data' : ''}`,
    // Crew View
    crewPinHint: 'Enter your crew PIN to manage report statuses and dispatch tankers. Your PIN is checked securely in the database and never stored on this device.',
    crewPinLabel: 'Crew PIN',
    crewPinPlaceholder: 'Enter crew PIN',
    unlockCrew: 'Unlock crew view',
    checkingPin: 'Checking PIN...',
    crewTabReports: 'Reports',
    crewTabTankers: 'Tanker queue',
    refresh: 'Refresh',
    lock: 'Lock',
    allWaitingTowns: 'All waiting towns',
    updateStatus: 'Update status',
    deliverNextIn: (town) => `Deliver next in ${town}`,
    delivering: 'Delivering...',
    waitingCount: (town, count) => `${town} (${count} waiting)`,
    noWaitingAny: 'No waiting tanker requests right now.',
    noWaitingTown: (town) => `No waiting tanker requests in ${town}.`,
    loadingQueue: 'Loading tanker queue...',
    noReportsDb: 'No reports in the database yet.'
  },
  ur: {
    aboutBtn: 'تعارف',
    aboutTitle: 'آب ریڈار کے بارے میں',
    aboutProblem: 'پانی کے مسائل اکثر رپورٹ نہیں ہوتے، اور خبر ملنے سے پہلے سڑکیں ڈوب جاتی ہیں۔',
    aboutStepReport: 'لیک یا ڈوبی ہوئی سڑک کی تصویر اور مقام کے ساتھ رپورٹ کریں۔',
    aboutStepTrack: 'نقشے پر ہر رپورٹ کی صورتحال دیکھیں: نئی، کام جاری یا حل شدہ۔',
    aboutStepTanker: 'پانی کا ٹینکر منگوائیں اور قطار میں اپنا نمبر دیکھیں۔',
    aboutAi: 'Gemini تصویر دیکھ کر فوری ضرورت کا اندازہ لگاتا ہے۔ یہ غلط بھی ہو سکتا ہے۔',
    brand: 'آب ریڈار',
    brandAab: 'آب',
    brandRadar: 'ریڈار',
    tagline: 'کمیونٹی کو جوڑنا، پانی کی نگرانی۔',
    pageTitle: 'آب ریڈار — کمیونٹی کو جوڑنا، پانی کی نگرانی۔',
    heroTitle: 'کراچی کے پانی کے مسائل، براہ راست نقشے پر',
    heroSubtitle: 'لیک، زیرِ آب سڑکیں اور مرمت کی پیش رفت دیکھیں۔',
    ctaReport: 'مسئلہ رپورٹ کریں',
    ctaTanker: 'ٹینکر منگوائیں',
    checkFloods: 'قریبی سیلاب چیک کریں',
    checkingFloods: 'آپ کا مقام چیک ہو رہا ہے...',
    checkMapCenter: 'نقشے کے مرکز پر چیک کریں',
    gpsDeniedNearby: 'GPS دستیاب نہیں۔ نقشہ کسی سڑک پر لے جائیں اور "نقشے کے مرکز پر چیک کریں" دبائیں۔',
    gpsUnsupportedNearby: 'اس ڈیوائس پر GPS دستیاب نہیں۔ "نقشے کے مرکز پر چیک کریں" دبائیں۔',
    floodWarnPrefix: 'اس سڑک سے بچیں',
    floodWarnAction: 'نقشے پر دیکھیں',
    floodWarnBody: (urgency, dist) => `${dist} کے فاصلے پر ${urgency} والی زیرِ آب سڑک ہے۔`,
    floodClear: (dist) =>
      dist
        ? `1 کلومیٹر کے اندر کوئی شدید زیرِ آب سڑک نہیں۔ قریب ترین ${dist} دور ہے۔`
        : 'اس وقت کوئی شدید زیرِ آب سڑک رپورٹ نہیں ہے۔',
    countNew: 'نئے',
    countProgress: 'کام جاری',
    countFixed: 'حل شدہ',
    filterAll: 'سب',
    legendNew: 'سرخ: نئے',
    legendProgress: 'پیلا: کام جاری',
    legendFixed: 'سبز: حل شدہ',
    findMe: 'میرا مقام',
    findingMe: 'تلاش...',
    showAllKarachi: 'پورا کراچی دکھائیں',
    closeDetail: 'بند کریں',
    backToSummary: 'واپس',
    statusTimeline: 'اسٹیٹس کی پیش رفت',
    youAreHere: 'آپ یہاں ہیں',
    gpsDeniedMap: 'GPS دستیاب نہیں۔ مقام کی اجازت دیں یا نقشے پر کراچی دیکھیں۔',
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
    confirmBtn: 'میں نے بھی دیکھا',
    confirmedBtn: 'تصدیق شدہ',
    saving: 'محفوظ ہو رہا ہے...',
    langToggleLabel: 'EN',
    demoData: 'ڈیمو ڈیٹا',
    awaitingReview: 'جائزے کا انتظار',
    statusPrefix: 'اسٹیٹس',
    assessmentPrefix: 'تجزیہ',
    photoCheckYes: 'تصویر کی جانچ: پانی کا مسئلہ نظر آ رہا ہے',
    photoCheckNo: 'تصویر کی جانچ: پانی کا واضح مسئلہ نظر نہیں آیا',
    photoUnavailable: 'تصویر دستیاب نہیں',
    loadingReports: 'کراچی کی رپورٹس لوڈ ہو رہی ہیں...',
    noReportsYet: 'ابھی کوئی رپورٹ نہیں۔ پہلی رپورٹ کے لیے "مسئلہ رپورٹ کریں" دبائیں۔',
    noReportsMatch: 'اس اسٹیٹس کے مطابق کوئی رپورٹ نہیں۔',
    showingReports: (shown, total, demoCount) =>
      `${total} میں سے ${shown} رپورٹس نظر آ رہی ہیں${demoCount > 0 ? ` (${demoCount} ڈیمو ڈیٹا)` : ''}۔`,
    // Types
    type_leak: 'لیک',
    type_flooded_street: 'زیرِ آب سڑک',
    type_sewage_overflow: 'سیوریج کا ابلنا',
    type_no_water: 'پانی بند',
    // Statuses
    status_new: 'نئی',
    status_in_progress: 'کام جاری',
    status_fixed: 'حل شدہ',
    // Urgency
    urgency_pending: 'اہمیت چیک ہو رہی ہے...',
    urgency_low: 'کم اہمیت',
    urgency_medium: 'درمیانی اہمیت',
    urgency_high: 'زیادہ اہمیت',
    urgency_critical: 'انتہائی خطرناک',
    // Report Form
    problemType: 'مسئلے کی قسم',
    photoRequiredNote: 'تصویر ضروری',
    photoOptionalNote: 'تصویر اختیاری',
    photoLabelRequired: (typeLabel) => `تصویر (${typeLabel} کے لیے ضروری)`,
    photoLabelOptional: (typeLabel) => `تصویر (${typeLabel} کے لیے اختیاری)`,
    photoHint: 'تصویر کھینچیں یا گیلری سے منتخب کریں۔ خودکار طور پر 1280px JPEG میں چھوٹی ہو جائے گی۔',
    removePhoto: 'تصویر ہٹائیں',
    compressingPhoto: 'تصویر تیار کی جا رہی ہے...',
    locationLabel: 'مقام',
    useMyLocation: 'میرا مقام استعمال کریں',
    findingLocation: 'مقام تلاش ہو رہا ہے...',
    locPrompt: '"میرا مقام استعمال کریں" دبائیں یا نقشے پر کہیں ٹیپ کریں۔',
    locFound: 'مقام مل گیا۔ پن گھسیٹیں یا نقشے پر ٹیپ کر کے درست کریں۔',
    locPinned: 'نقشے پر پن لگ گیا۔ درست کرنے کے لیے گھسیٹیں۔',
    locAdjusted: 'پن درست ہو گیا۔ بھیجنے کے لیے تیار۔',
    locDenied: 'GPS کی اجازت نہیں ملی۔ نقشے پر ٹیپ کر کے پن لگائیں۔',
    locOutside: 'براہ کرم کراچی کے اندر مقام منتخب کریں۔',
    descLabel: 'مختصر تفصیل',
    descPlaceholder: 'مسئلہ مختصراً لکھیں (مثلاً بس اسٹاپ کے پاس پانی جمع ہے، پائپ ٹوٹا ہوا ہے)۔',
    submitReport: 'رپورٹ جمع کروائیں',
    uploadingPhoto: 'تصویر اپ لوڈ ہو رہی ہے...',
    savingReport: 'رپورٹ محفوظ ہو رہی ہے...',
    reportSuccessTitle: 'رپورٹ کامیابی سے جمع ہو گئی۔',
    reportSuccessBody: 'آپ کا پن اب نقشے پر "نئی" اسٹیٹس کے ساتھ لائیو ہے۔',
    ratingUrgency: 'اہمیت کا جائزہ لیا جا رہا ہے...',
    awaitingReviewSaved: 'اہمیت: جائزے کا انتظار (رپورٹ محفوظ ہے)۔',
    reportAnother: 'ایک اور رپورٹ کریں',
    // Tanker Form
    fullName: 'پورا نام',
    namePlaceholder: 'آپ کا نام (صرف عملے کے لیے محفوظ)',
    phoneLabel: 'فون نمبر',
    phoneHint: 'آپ کا نام اور فون نمبر عوامی طور پر کبھی نہیں دکھایا جائے گا۔',
    townLabel: 'کراچی کا علاقہ',
    selectTown: 'اپنا علاقہ منتخب کریں',
    sizeLabel: 'ٹینکر کا سائز',
    joinQueue: 'ٹینکر کی قطار میں شامل ہوں',
    submittingRequest: 'درخواست بھیجی جا رہی ہے...',
    refreshPosition: 'نمبر تازہ کریں',
    refreshing: 'تازہ ہو رہا ہے...',
    requestAnotherTanker: 'ایک اور ٹینکر منگوائیں',
    checkingSavedTicket: 'محفوظ شدہ ٹکٹ چیک ہو رہا ہے...',
    tankerDeliveredTitle: 'ٹینکر پہنچا دیا گیا',
    tankerCompletedFor: (town) => `${town} میں ڈیلیوری مکمل`,
    tankerQueueHeadline: (pos, town) => `${town} کی قطار میں آپ کا نمبر #${pos} ہے`,
    tankerAutoRefresh: 'ہر 5 سیکنڈ میں آپ کا نمبر خودکار طور پر تازہ ہوتا ہے۔',
    tankerDeliveredHint: 'ایک اور ٹینکر چاہیے؟ نیچے "ایک اور ٹینکر منگوائیں" دبائیں۔',
    tankerMeta: (ref, size, total, town, isDemo) =>
      `ٹکٹ ${ref} · ${size} gal · ${town} میں ${total} انتظار میں${isDemo ? ' · ڈیمو ڈیٹا' : ''}`,
    // Crew View
    crewPinHint: 'رپورٹس اپ ڈیٹ کرنے اور ٹینکر بھیجنے کے لیے عملے کا PIN درج کریں۔ PIN صرف ڈیٹا بیس میں چیک ہوتا ہے۔',
    crewPinLabel: 'عملے کا PIN',
    crewPinPlaceholder: 'PIN درج کریں',
    unlockCrew: 'عملہ ویو کھولیں',
    checkingPin: 'PIN چیک ہو رہا ہے...',
    crewTabReports: 'رپورٹس',
    crewTabTankers: 'ٹینکر قطار',
    refresh: 'تازہ کریں',
    lock: 'لاک کریں',
    allWaitingTowns: 'تمام علاقے',
    updateStatus: 'اسٹیٹس بدلیں',
    deliverNextIn: (town) => `${town} میں اگلا ٹینکر دیں`,
    delivering: 'ڈیلیور ہو رہا ہے...',
    waitingCount: (town, count) => `${town} (${count} انتظار میں)`,
    noWaitingAny: 'اس وقت کوئی ٹینکر درخواست انتظار میں نہیں ہے۔',
    noWaitingTown: (town) => `${town} میں کوئی ٹینکر انتظار میں نہیں۔`,
    loadingQueue: 'ٹینکر قطار لوڈ ہو رہی ہے...',
    noReportsDb: 'ابھی ڈیٹا بیس میں کوئی رپورٹ نہیں۔'
  }
}

let currentLang = (() => {
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY) === 'ur' ? 'ur' : 'en'
  } catch {
    return 'en'
  }
})()

const listeners = new Set()

export function getLang() {
  return currentLang
}

export function t(key, ...args) {
  const val = DICT[currentLang]?.[key] ?? DICT.en[key] ?? key
  return typeof val === 'function' ? val(...args) : val
}

export function typeLabel(type) {
  return t(`type_${type}`) || type
}

export function statusLabel(status) {
  return t(`status_${status}`) || status
}

export function urgencyLabel(urgency) {
  if (!urgency) return t('awaitingReview')
  return t(`urgency_${urgency}`) || urgency
}

export function setLang(lang) {
  currentLang = lang === 'ur' ? 'ur' : 'en'
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, currentLang)
  } catch {
    // Ignore storage errors
  }

  document.documentElement.lang = currentLang
  document.documentElement.dir = currentLang === 'ur' ? 'rtl' : 'ltr'
  document.title = t('pageTitle')

  const nodes = document.querySelectorAll('[data-i18n]')
  for (const node of nodes) {
    const key = node.dataset.i18n
    if (key) {
      node.textContent = t(key)
    }
  }

  for (const cb of listeners) {
    cb(currentLang)
  }
}

export function onLangChange(callback) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}
