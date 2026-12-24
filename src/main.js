import './style.css'
import './about.js'
import {
  supabase,
  requireSupabase,
  isSupabaseConfigured,
  supabaseConfigError
} from './supabase.js'
import { CONFIRMED_STORAGE_KEY } from './config.js'
import { getLang, setLang, t, typeLabel, statusLabel, urgencyLabel, onLangChange } from './i18n.js'
import { createEl, isValidHttpUrl, timeAgo, haversineKm } from './utils.js'
import {
  map,
  renderReportsOnMap,
  focusReportOnMap,
  setSelectedPin,
  showUserLocation,
  showAllKarachi,
  getStatusGlyph,
  getNightStatusColor
} from './map.js'
import { initReportView } from './report.js'
import { initTankerView } from './tanker.js'
import { initCrewView } from './crew.js'

const views = {
  map: document.getElementById('view-map'),
  report: document.getElementById('view-report'),
  tanker: document.getElementById('view-tanker'),
  crew: document.getElementById('view-crew')
}

const navButtons = document.querySelectorAll('.nav-btn[data-nav-target]')
const allNavTriggers = document.querySelectorAll('[data-nav-target]')
const filterButtons = document.querySelectorAll('[data-status-filter]')
const globalBanner = document.getElementById('globalBanner')
const floodWarningBanner = document.getElementById('floodWarningBanner')
const langToggleBtn = document.getElementById('langToggleBtn')
const checkNearbyBtn = document.getElementById('checkNearbyBtn')
const checkMapCenterBtn = document.getElementById('checkMapCenterBtn')
const findMeBtn = document.getElementById('findMeBtn')
const showAllBtn = document.getElementById('showAllBtn')
const nearbyStatus = document.getElementById('nearbyStatus')
const mapFeedback = document.getElementById('mapFeedback')
const mapPanel = document.getElementById('mapPanel')
const mapDetailMount = document.getElementById('mapDetailMount')
const mapSheetBackdrop = document.getElementById('mapSheetBackdrop')
const countNewEl = document.getElementById('countNew')
const countInProgressEl = document.getElementById('countInProgress')
const countFixedEl = document.getElementById('countFixed')

let activeView = 'map'
let reports = []
let activeStatusFilter = 'all'
let selectedReportId = null
let realtimeChannel = null
let reportController = null
let crewController = null
let userCoords = null
let confirmedIds = loadConfirmedIds()
let prevCounts = null

function loadConfirmedIds() {
  try {
    const raw = window.localStorage.getItem(CONFIRMED_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function saveConfirmedIds() {
  try {
    window.localStorage.setItem(CONFIRMED_STORAGE_KEY, JSON.stringify([...confirmedIds]))
  } catch {
    // Ignore storage errors
  }
}

function formatDistance(km) {
  if (km < 1) {
    return `${Math.max(10, Math.round(km * 1000))} m`
  }
  return `${km.toFixed(1)} km`
}

function showNearbyStatus(message, isError = false) {
  if (!nearbyStatus) return
  nearbyStatus.textContent = message
  nearbyStatus.classList.toggle('is-error', isError)
  nearbyStatus.hidden = false
}

function updateFloodWarning({ showClearMessage = false } = {}) {
  if (!floodWarningBanner) return

  if (!userCoords) {
    floodWarningBanner.hidden = true
    floodWarningBanner.textContent = ''
    return
  }

  let nearestAny = null
  let nearestWithin1Km = null

  for (const report of reports) {
    if (report.type !== 'flooded_street') continue
    if (report.status === 'fixed') continue
    if (report.urgency !== 'high' && report.urgency !== 'critical') continue

    const lat = Number(report.latitude)
    const lng = Number(report.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue

    const distKm = haversineKm(userCoords.lat, userCoords.lng, lat, lng)
    if (!nearestAny || distKm < nearestAny.distKm) {
      nearestAny = { report, distKm }
    }
    if (distKm <= 1.0 && (!nearestWithin1Km || distKm < nearestWithin1Km.distKm)) {
      nearestWithin1Km = { report, distKm }
    }
  }

  if (!nearestWithin1Km) {
    floodWarningBanner.hidden = true
    floodWarningBanner.textContent = ''
    if (showClearMessage) {
      showNearbyStatus(
        t('floodClear', nearestAny ? formatDistance(nearestAny.distKm) : null),
        false
      )
      if (checkMapCenterBtn) checkMapCenterBtn.hidden = false
    }
    return
  }

  const distanceText = formatDistance(nearestWithin1Km.distKm)
  const uText = urgencyLabel(nearestWithin1Km.report.urgency)

  floodWarningBanner.textContent = ''
  const msg = createEl('span', {
    className: 'flood-banner-text',
    text: `${t('floodWarnPrefix')} — ${t('floodWarnBody', uText, distanceText)}`
  })
  const viewBtn = createEl('button', {
    className: 'btn btn-sm flood-banner-btn',
    attrs: { type: 'button' },
    text: t('floodWarnAction')
  })
  viewBtn.addEventListener('click', () => {
    activeStatusFilter = 'all'
    for (const item of filterButtons) {
      item.classList.toggle('is-active', item.dataset.statusFilter === 'all')
    }
    refreshMapView()
    switchView('map')
    window.setTimeout(() => focusReportOnMap(nearestWithin1Km.report.id), 120)
  })

  floodWarningBanner.append(msg, viewBtn)
  floodWarningBanner.hidden = false
  showNearbyStatus(`${t('floodWarnPrefix')} — ${distanceText}`, false)
}

async function handleConfirmReport(reportId) {
  const client = requireSupabase()
  const { data, error } = await client.rpc('confirm_report', {
    p_report_id: reportId
  })

  if (error) {
    throw new Error(`Could not confirm: ${error.message}`)
  }

  const nextCount = Number(data)
  confirmedIds.add(reportId)
  saveConfirmedIds()

  const idx = reports.findIndex((item) => item.id === reportId)
  if (idx !== -1 && Number.isFinite(nextCount)) {
    reports[idx] = { ...reports[idx], confirmations: nextCount }
  }

  return Number.isFinite(nextCount) ? nextCount : 1
}

function buildStatusTimeline(currentStatus) {
  const steps = ['new', 'in_progress', 'fixed']
  const currentIdx = Math.max(0, steps.indexOf(currentStatus))

  const wrap = createEl('div', { className: 'detail-timeline-wrap' })
  wrap.appendChild(
    createEl('p', { className: 'detail-section-label', text: t('statusTimeline') })
  )

  const track = createEl('ol', { className: 'status-timeline' })

  steps.forEach((stepKey, idx) => {
    const isReached = idx <= currentIdx
    const isCurrent = idx === currentIdx
    const item = createEl('li', {
      className: `timeline-step${isReached ? ' is-reached' : ''}${isCurrent ? ' is-current' : ''}`
    })
    const node = createEl('span', {
      className: 'timeline-node',
      attrs: { 'aria-hidden': 'true' },
      text: getStatusGlyph(stepKey)
    })
    if (isReached) {
      node.style.backgroundColor = getNightStatusColor(stepKey)
      node.style.borderColor = '#101820'
    }
    const label = createEl('span', {
      className: 'timeline-label',
      text: statusLabel(stepKey)
    })
    item.append(node, label)
    track.appendChild(item)
  })

  wrap.appendChild(track)
  return wrap
}

function renderReportDetailCard(report) {
  if (!mapDetailMount || !mapPanel || !report) return

  const tLabel = typeLabel(report.type)
  const sLabel = statusLabel(report.status)
  const uLabel = urgencyLabel(report.urgency)
  const isConfirmed = confirmedIds.has(report.id)
  const confirmCount = Number(report.confirmations) || 0

  mapDetailMount.textContent = ''

  const handle = createEl('div', {
    className: 'sheet-handle',
    attrs: { 'aria-hidden': 'true' }
  })

  const header = createEl('div', { className: 'detail-header' })
  const titleGroup = createEl('div', { className: 'detail-title-group' })
  const title = createEl('h2', { className: 'detail-title', text: tLabel })
  const meta = createEl('p', {
    className: 'detail-meta',
    text: report.is_demo
      ? `${uLabel} · ${timeAgo(report.created_at)} · ${t('demoData')}`
      : `${uLabel} · ${timeAgo(report.created_at)}`
  })
  titleGroup.append(title, meta)

  const closeBtn = createEl('button', {
    className: 'btn btn-secondary btn-sm detail-close-btn',
    attrs: { type: 'button', 'aria-label': t('closeDetail') },
    text: t('closeDetail')
  })
  closeBtn.addEventListener('click', closeReportDetail)
  header.append(titleGroup, closeBtn)

  const body = createEl('div', { className: 'detail-body' })

  if (isValidHttpUrl(report.photo_url)) {
    const imgWrap = createEl('div', { className: 'detail-photo-wrap' })
    const img = createEl('img', {
      className: 'detail-photo',
      attrs: {
        src: report.photo_url,
        alt: `${tLabel} report photo`,
        loading: 'lazy',
        referrerpolicy: 'no-referrer'
      }
    })
    img.addEventListener('error', () => {
      img.remove()
      imgWrap.textContent = t('photoUnavailable')
      imgWrap.classList.add('is-fallback')
    })
    imgWrap.appendChild(img)
    body.appendChild(imgWrap)
  }

  const desc = createEl('p', {
    className: 'detail-desc',
    attrs: { dir: 'auto' },
    text: report.description || ''
  })
  body.appendChild(desc)

  const statusLine = createEl('div', { className: 'detail-urgency-row' })
  const statusDot = createEl('span', {
    className: 'legend-swatch',
    attrs: { 'aria-hidden': 'true' },
    text: getStatusGlyph(report.status)
  })
  statusDot.style.backgroundColor = getNightStatusColor(report.status)
  statusLine.append(
    statusDot,
    createEl('strong', { text: `${t('statusPrefix')}: ${sLabel}` }),
    createEl('span', { className: 'detail-urgency-sep', text: '·' }),
    createEl('span', { className: 'detail-urgency-text', text: uLabel })
  )
  body.appendChild(statusLine)

  body.appendChild(buildStatusTimeline(report.status))

  if (report.ai_reason) {
    const reasonWrap = createEl('p', { className: 'popup-ai-reason' })
    reasonWrap.append(
      createEl('strong', { text: `${t('assessmentPrefix')}: ` }),
      createEl('span', { attrs: { dir: 'auto' }, text: report.ai_reason })
    )
    body.appendChild(reasonWrap)
  }

  if (typeof report.ai_shows_water === 'boolean') {
    body.appendChild(
      createEl('p', {
        className: 'detail-meta',
        text: report.ai_shows_water ? t('photoCheckYes') : t('photoCheckNo')
      })
    )
  }

  const confirmRow = createEl('div', { className: 'detail-confirm-row' })
  const confirmBtn = createEl('button', {
    className: `btn btn-lg btn-block ${isConfirmed ? 'btn-secondary' : 'btn-primary'}`,
    attrs: {
      type: 'button',
      ...(isConfirmed ? { disabled: 'disabled' } : {})
    },
    text: `${isConfirmed ? t('confirmedBtn') : t('confirmBtn')} (${confirmCount})`
  })
  const confirmErr = createEl('p', { className: 'popup-confirm-err' })
  confirmErr.hidden = true

  if (!isConfirmed) {
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true
      confirmBtn.classList.add('is-loading')
      confirmErr.hidden = true
      confirmBtn.textContent = t('saving')
      try {
        const nextCount = await handleConfirmReport(report.id)
        confirmBtn.classList.remove('btn-primary', 'is-loading')
        confirmBtn.classList.add('btn-secondary')
        confirmBtn.textContent = `${t('confirmedBtn')} (${nextCount})`
      } catch (err) {
        confirmBtn.disabled = false
        confirmBtn.classList.remove('is-loading')
        confirmBtn.textContent = `${t('confirmBtn')} (${confirmCount})`
        confirmErr.textContent = err.message || 'Could not confirm report.'
        confirmErr.hidden = false
      }
    })
  }

  confirmRow.append(confirmBtn, confirmErr)
  body.appendChild(confirmRow)

  mapDetailMount.append(handle, header, body)
  mapDetailMount.hidden = false
  if (mapSheetBackdrop) mapSheetBackdrop.hidden = false
  mapPanel.classList.add('has-detail')
}

function openReportDetail(reportId) {
  const report = reports.find((item) => item.id === reportId)
  if (!report) return
  selectedReportId = report.id
  setSelectedPin(report.id)
  renderReportDetailCard(report)
}

function closeReportDetail() {
  selectedReportId = null
  setSelectedPin(null)
  if (mapDetailMount) {
    mapDetailMount.hidden = true
    mapDetailMount.textContent = ''
  }
  if (mapSheetBackdrop) mapSheetBackdrop.hidden = true
  if (mapPanel) mapPanel.classList.remove('has-detail')
}

if (mapSheetBackdrop) {
  mapSheetBackdrop.addEventListener('click', closeReportDetail)
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && selectedReportId) {
    closeReportDetail()
  }
})

export function showGlobalError(message) {
  globalBanner.textContent = message
  globalBanner.classList.remove('is-warning')
  globalBanner.hidden = false
}

export function clearGlobalBanner() {
  globalBanner.textContent = ''
  globalBanner.hidden = true
}

export function switchView(target) {
  if (!views[target]) return
  activeView = target

  for (const [key, section] of Object.entries(views)) {
    const isActive = key === target
    section.hidden = !isActive
    section.classList.toggle('view-active', isActive)
  }

  for (const btn of navButtons) {
    const isActive = btn.dataset.navTarget === target
    btn.classList.toggle('is-active', isActive)
    if (isActive) {
      btn.setAttribute('aria-current', 'page')
    } else {
      btn.removeAttribute('aria-current')
    }
  }

  if (target === 'map') {
    window.setTimeout(() => map.invalidateSize(), 60)
  } else {
    if (mapSheetBackdrop) mapSheetBackdrop.hidden = true
    if (target === 'report' && reportController) {
      reportController.onShow()
    } else if (target === 'crew' && crewController) {
      crewController.onShow()
    }
  }
}

function setCountValue(el, nextValue, prevValue) {
  el.textContent = String(nextValue)
  if (prevCounts !== null && prevValue !== nextValue) {
    el.classList.remove('is-updated')
    void el.offsetWidth
    el.classList.add('is-updated')
  }
}

function updateCounts() {
  let newCount = 0
  let progressCount = 0
  let fixedCount = 0

  for (const report of reports) {
    if (report.status === 'new') newCount += 1
    else if (report.status === 'in_progress') progressCount += 1
    else if (report.status === 'fixed') fixedCount += 1
  }

  setCountValue(countNewEl, newCount, prevCounts?.newCount)
  setCountValue(countInProgressEl, progressCount, prevCounts?.progressCount)
  setCountValue(countFixedEl, fixedCount, prevCounts?.fixedCount)
  prevCounts = { newCount, progressCount, fixedCount }
}

function refreshMapView(customMessage = null) {
  updateCounts()
  const shown = renderReportsOnMap(reports, activeStatusFilter, {
    selectedReportId,
    onSelectReport: openReportDetail
  })
  updateFloodWarning()

  if (selectedReportId) {
    const current = reports.find((r) => r.id === selectedReportId)
    if (current) {
      renderReportDetailCard(current)
    } else {
      closeReportDetail()
    }
  }

  if (customMessage) {
    mapFeedback.textContent = customMessage
    mapFeedback.classList.remove('is-error')
    return
  }

  if (reports.length === 0) {
    mapFeedback.textContent = t('noReportsYet')
    mapFeedback.classList.remove('is-error')
    return
  }

  if (shown === 0) {
    mapFeedback.textContent = t('noReportsMatch')
    mapFeedback.classList.remove('is-error')
    return
  }

  const demoCount = reports.filter((r) => r.is_demo).length
  mapFeedback.textContent = t('showingReports', shown, reports.length, demoCount)
  mapFeedback.classList.remove('is-error')
}

function upsertReport(incoming) {
  const { _onlyIfPending, ...clean } = incoming
  const idx = reports.findIndex((item) => item.id === clean.id)
  if (idx === -1) {
    reports.unshift(clean)
  } else {
    if (_onlyIfPending && reports[idx].urgency && reports[idx].urgency !== 'pending') {
      return
    }
    reports[idx] = clean
  }
  reports.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  refreshMapView()
  if (crewController) crewController.onReportsChanged()
}

function removeReport(id) {
  reports = reports.filter((item) => item.id !== id)
  if (selectedReportId === id) {
    closeReportDetail()
  }
  refreshMapView()
  if (crewController) crewController.onReportsChanged()
}

export function getReports() {
  return reports
}

export async function loadReports() {
  if (!supabase) {
    showGlobalError(supabaseConfigError)
    mapFeedback.textContent = supabaseConfigError
    mapFeedback.classList.add('is-error')
    return
  }

  mapFeedback.textContent = t('loadingReports')
  mapFeedback.classList.remove('is-error')

  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    const msg = `Could not load reports from Supabase: ${error.message}`
    showGlobalError(msg)
    mapFeedback.textContent = msg
    mapFeedback.classList.add('is-error')
    return
  }

  clearGlobalBanner()
  reports = Array.isArray(data) ? data : []
  refreshMapView()
}

function subscribeToReportsRealtime() {
  if (!supabase) return

  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel)
  }

  realtimeChannel = supabase
    .channel('paani-alert-reports')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'reports' },
      (payload) => {
        if (payload.new) upsertReport(payload.new)
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'reports' },
      (payload) => {
        if (payload.new) upsertReport(payload.new)
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'reports' },
      (payload) => {
        if (payload.old?.id) removeReport(payload.old.id)
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        if (globalBanner.textContent === 'Live updates disconnected. Refresh the page if new reports stop appearing.') {
          clearGlobalBanner()
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        showGlobalError(
          'Live updates disconnected. Refresh the page if new reports stop appearing.'
        )
      }
    })
}

for (const trigger of allNavTriggers) {
  trigger.addEventListener('click', (event) => {
    event.preventDefault()
    const target = trigger.dataset.navTarget
    if (target) switchView(target)
  })
}

for (const btn of filterButtons) {
  btn.addEventListener('click', () => {
    activeStatusFilter = btn.dataset.statusFilter || 'all'
    for (const item of filterButtons) {
      item.classList.toggle('is-active', item === btn)
    }
    refreshMapView()
  })
}

onLangChange(() => {
  if (langToggleBtn) {
    langToggleBtn.textContent = t('langToggleLabel')
  }
  updateFloodWarning()
  if (reports.length > 0) {
    refreshMapView()
  } else if (selectedReportId) {
    const current = reports.find((r) => r.id === selectedReportId)
    if (current) renderReportDetailCard(current)
  }
  window.setTimeout(() => map.invalidateSize(), 60)
})

if (langToggleBtn) {
  langToggleBtn.addEventListener('click', () => {
    setLang(getLang() === 'en' ? 'ur' : 'en')
  })
}

if (showAllBtn) {
  showAllBtn.addEventListener('click', () => {
    closeReportDetail()
    showAllKarachi()
  })
}

function setFindMeLoading(busy) {
  if (!findMeBtn) return
  findMeBtn.disabled = busy
  findMeBtn.classList.toggle('is-loading', busy)
  const label = findMeBtn.querySelector('span')
  if (label) label.textContent = busy ? t('findingMe') : t('findMe')
}

if (findMeBtn) {
  findMeBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showNearbyStatus(t('gpsDeniedMap'), true)
      return
    }

    setFindMeLoading(true)

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFindMeLoading(false)
        userCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        }
        showUserLocation(userCoords.lat, userCoords.lng)
        updateFloodWarning({ showClearMessage: true })
      },
      () => {
        setFindMeLoading(false)
        showNearbyStatus(t('gpsDeniedMap'), true)
      },
      {
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 30000
      }
    )
  })
}

if (checkMapCenterBtn) {
  checkMapCenterBtn.addEventListener('click', () => {
    const center = map.getCenter()
    userCoords = { lat: center.lat, lng: center.lng }
    updateFloodWarning({ showClearMessage: true })
  })
}

if (checkNearbyBtn) {
  checkNearbyBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showNearbyStatus(t('gpsUnsupportedNearby'), true)
      if (checkMapCenterBtn) checkMapCenterBtn.hidden = false
      return
    }

    checkNearbyBtn.disabled = true
    checkNearbyBtn.classList.add('is-loading')
    checkNearbyBtn.textContent = t('checkingFloods')
    showNearbyStatus(t('checkingFloods'), false)

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        checkNearbyBtn.disabled = false
        checkNearbyBtn.classList.remove('is-loading')
        checkNearbyBtn.textContent = t('checkFloods')
        userCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        }
        showUserLocation(userCoords.lat, userCoords.lng)
        updateFloodWarning({ showClearMessage: true })
      },
      () => {
        checkNearbyBtn.disabled = false
        checkNearbyBtn.classList.remove('is-loading')
        checkNearbyBtn.textContent = t('checkFloods')
        showNearbyStatus(t('gpsDeniedNearby'), true)
        if (checkMapCenterBtn) checkMapCenterBtn.hidden = false
      },
      {
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 30000
      }
    )
  })
}

async function initApp() {
  reportController = initReportView({
    onReportCreated(created) {
      upsertReport(created)
    },
    onViewOnMap(reportId) {
      activeStatusFilter = 'all'
      for (const item of filterButtons) {
        item.classList.toggle('is-active', item.dataset.statusFilter === 'all')
      }
      refreshMapView()
      switchView('map')
      window.setTimeout(() => focusReportOnMap(reportId), 120)
    }
  })

  initTankerView()

  crewController = initCrewView({
    getReports,
    onReportUpdated(updated) {
      upsertReport(updated)
    }
  })

  // Apply persisted language across all modules after they mount
  setLang(getLang())

  if (!isSupabaseConfigured) {
    showGlobalError(supabaseConfigError)
    mapFeedback.textContent = supabaseConfigError
    mapFeedback.classList.add('is-error')
    return
  }

  await loadReports()
  subscribeToReportsRealtime()

  if (activeView === 'map') {
    window.setTimeout(() => map.invalidateSize(), 100)
  }
}

initApp()