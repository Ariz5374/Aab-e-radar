import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import {
  KARACHI_CENTER,
  KARACHI_ZOOM
} from './config.js'
import { t, typeLabel, statusLabel } from './i18n.js'

const MAP_MAX_BOUNDS = [
  [24.55, 66.55],
  [25.35, 67.65]
]

const NIGHT_STATUS_COLORS = {
  new: '#FF6B63',
  in_progress: '#FF8C42',
  fixed: '#4ADE80'
}

const SVG_NS = 'http://www.w3.org/2000/svg'

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export const map = L.map('map', {
  zoomControl: true,
  minZoom: 10,
  maxZoom: 18,
  maxBounds: MAP_MAX_BOUNDS,
  maxBoundsViscosity: 0.7,
  scrollWheelZoom: true
}).setView(KARACHI_CENTER, KARACHI_ZOOM)

L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
  {
    attribution: 'Tiles &copy; Esri &mdash; Esri, TomTom, Garmin, OpenStreetMap contributors',
    maxZoom: 18
  }
).addTo(map)

let resizeRaf = null
function scheduleMapResize() {
  if (resizeRaf) window.cancelAnimationFrame(resizeRaf)
  resizeRaf = window.requestAnimationFrame(() => {
    map.invalidateSize()
    resizeRaf = null
  })
}

window.addEventListener('resize', scheduleMapResize)
window.addEventListener('orientationchange', () => {
  window.setTimeout(scheduleMapResize, 150)
})

function createClusterIcon(cluster) {
  const children = cluster.getAllChildMarkers()
  let hasNew = false
  let hasProgress = false

  for (const child of children) {
    const status = child.options.reportStatus
    if (status === 'new') {
      hasNew = true
      break
    }
    if (status === 'in_progress') {
      hasProgress = true
    }
  }

  const toneClass = hasNew ? 'is-new' : hasProgress ? 'is-progress' : 'is-fixed'
  const count = cluster.getChildCount()
  const size = count >= 100 ? 46 : count >= 10 ? 42 : 38

  const el = document.createElement('div')
  el.className = `radar-cluster ${toneClass}`
  el.textContent = String(count)

  return L.divIcon({
    html: el,
    className: 'radar-cluster-wrapper',
    iconSize: L.point(size, size),
    iconAnchor: L.point(size / 2, size / 2)
  })
}

const clusterGroup = L.markerClusterGroup({
  showCoverageOnHover: false,
  zoomToBoundsOnClick: true,
  spiderfyOnMaxZoom: true,
  spiderfyDistanceMultiplier: 1.35,
  maxClusterRadius: 46,
  animate: !prefersReducedMotion(),
  animateAddingMarkers: false,
  iconCreateFunction: createClusterIcon
}).addTo(map)

const markerById = new Map()
const seenPinIds = new Set()
let userLocationMarker = null
let activeSelectedId = null
let lastSelectHandler = null

export function getStatusGlyph(status) {
  if (status === 'fixed') return '✓'
  if (status === 'in_progress') return '…'
  return '!'
}

export function getNightStatusColor(status) {
  return NIGHT_STATUS_COLORS[status] || NIGHT_STATUS_COLORS.new
}

function isUrgentUnfixed(report) {
  if (!report || report.status === 'fixed') return false
  return report.urgency === 'high' || report.urgency === 'critical'
}

function createTeardropSvg(color, glyph) {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 32 40')
  svg.setAttribute('width', '32')
  svg.setAttribute('height', '40')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('teardrop-pin-svg')

  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute(
    'd',
    'M16 38.5C16 38.5 3.5 23.8 3.5 15a12.5 12.5 0 1 1 25 0c0 8.8-12.5 23.5-12.5 23.5Z'
  )
  path.setAttribute('fill', color)
  path.setAttribute('stroke', '#101820')
  path.setAttribute('stroke-width', '2')
  path.setAttribute('stroke-linejoin', 'round')

  const label = document.createElementNS(SVG_NS, 'text')
  label.setAttribute('x', '16')
  label.setAttribute('y', glyph === '…' ? '14.5' : '15.5')
  label.setAttribute('text-anchor', 'middle')
  label.setAttribute('dominant-baseline', 'central')
  label.setAttribute('fill', '#101820')
  label.setAttribute('font-family', 'Plus Jakarta Sans, sans-serif')
  label.setAttribute('font-size', glyph === '…' ? '15' : '14')
  label.setAttribute('font-weight', '800')
  label.textContent = glyph

  svg.append(path, label)
  return svg
}

function createStatusIcon(report, { animate = false, selected = false } = {}) {
  const status = report.status || 'new'
  const color = getNightStatusColor(status)
  const root = document.createElement('div')
  root.className = `teardrop-pin-root status-pin-${status}${selected ? ' is-selected' : ''}`
  root.style.setProperty('--pin-color', color)
  root.setAttribute('aria-hidden', 'true')

  if (isUrgentUnfixed(report)) {
    const pulse = document.createElement('span')
    pulse.className = 'teardrop-pulse'
    root.appendChild(pulse)
  }

  const body = document.createElement('div')
  body.className = `teardrop-pin-body${animate ? ' is-entering' : ''}`
  body.appendChild(createTeardropSvg(color, getStatusGlyph(status)))
  root.appendChild(body)

  return L.divIcon({
    className: 'status-pin-wrapper',
    html: root,
    iconSize: [32, 40],
    iconAnchor: [16, 39],
    popupAnchor: [0, -34]
  })
}

export function setSelectedPin(reportId) {
  const prevId = activeSelectedId
  activeSelectedId = reportId || null

  if (prevId && markerById.has(prevId)) {
    const prevMarker = markerById.get(prevId)
    prevMarker.setIcon(
      createStatusIcon(prevMarker.options.reportData, { selected: false })
    )
    prevMarker.setZIndexOffset(0)
  }

  if (activeSelectedId && markerById.has(activeSelectedId)) {
    const nextMarker = markerById.get(activeSelectedId)
    nextMarker.setIcon(
      createStatusIcon(nextMarker.options.reportData, { selected: true })
    )
    nextMarker.setZIndexOffset(400)
  }
}

export function flyToLatLng(lat, lng, zoom = 15) {
  const target = [Number(lat), Number(lng)]
  if (!Number.isFinite(target[0]) || !Number.isFinite(target[1])) return
  if (prefersReducedMotion()) {
    map.setView(target, zoom, { animate: false })
  } else {
    map.flyTo(target, zoom, { duration: 0.75, easeLinearity: 0.25 })
  }
}

export function showUserLocation(lat, lng) {
  const coords = [Number(lat), Number(lng)]
  if (!Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) return

  if (!userLocationMarker) {
    const el = document.createElement('div')
    el.className = 'user-radar-dot'
    el.setAttribute('aria-hidden', 'true')
    const icon = L.divIcon({
      className: 'status-pin-wrapper',
      html: el,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    })
    userLocationMarker = L.marker(coords, {
      icon,
      interactive: true,
      title: t('youAreHere'),
      zIndexOffset: 500
    }).addTo(map)
    userLocationMarker.bindTooltip(t('youAreHere'), {
      direction: 'top',
      offset: [0, -10],
      className: 'radar-tooltip'
    })
  } else {
    userLocationMarker.setLatLng(coords)
    userLocationMarker.setTooltipContent(t('youAreHere'))
  }

  flyToLatLng(coords[0], coords[1], Math.max(map.getZoom(), 15))
}

export function showAllKarachi() {
  const layers = clusterGroup.getLayers()
  if (layers.length > 0) {
    const bounds = clusterGroup.getBounds()
    if (bounds.isValid()) {
      if (prefersReducedMotion()) {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 13, animate: false })
      } else {
        map.flyToBounds(bounds, { padding: [44, 44], maxZoom: 13, duration: 0.7 })
      }
      return
    }
  }

  flyToLatLng(KARACHI_CENTER[0], KARACHI_CENTER[1], KARACHI_ZOOM)
}

export function renderReportsOnMap(reports, statusFilter = 'all', options = {}) {
  const {
    selectedReportId = activeSelectedId,
    onSelectReport = lastSelectHandler
  } = options

  activeSelectedId = selectedReportId || null
  lastSelectHandler = typeof onSelectReport === 'function' ? onSelectReport : null

  clusterGroup.clearLayers()
  markerById.clear()

  const visible =
    statusFilter === 'all'
      ? reports
      : reports.filter((report) => report.status === statusFilter)

  const markersToAdd = []

  for (const report of visible) {
    const lat = Number(report.latitude)
    const lng = Number(report.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue

    const tLabel = typeLabel(report.type)
    const sLabel = statusLabel(report.status)
    const isSelected = activeSelectedId === report.id
    const isNewPin = !seenPinIds.has(report.id)
    seenPinIds.add(report.id)

    const marker = L.marker([lat, lng], {
      icon: createStatusIcon(report, { animate: isNewPin, selected: isSelected }),
      title: `${tLabel} (${sLabel})`,
      alt: `${tLabel} — ${sLabel}`,
      reportStatus: report.status,
      reportData: report,
      zIndexOffset: isSelected ? 400 : 0
    })

    marker.on('click', () => {
      setSelectedPin(report.id)
      flyToLatLng(lat, lng, Math.max(map.getZoom(), 15))
      if (lastSelectHandler) {
        lastSelectHandler(report.id)
      }
    })

    markersToAdd.push(marker)
    markerById.set(report.id, marker)
  }

  clusterGroup.addLayers(markersToAdd)
  return visible.length
}

export function focusReportOnMap(reportId) {
  const marker = markerById.get(reportId)
  if (!marker) return

  clusterGroup.zoomToShowLayer(marker, () => {
    const latLng = marker.getLatLng()
    setSelectedPin(reportId)
    flyToLatLng(latLng.lat, latLng.lng, Math.max(map.getZoom(), 15))
    if (lastSelectHandler) {
      lastSelectHandler(reportId)
    }
  })
}