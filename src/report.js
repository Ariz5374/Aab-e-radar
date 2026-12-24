import L from 'leaflet'
import {
  KARACHI_CENTER,
  KARACHI_BOUNDS,
  REPORT_TYPES,
  REPORT_TYPE_MAP,
  STORAGE_BUCKET
} from './config.js'
import { t, typeLabel, urgencyLabel, onLangChange } from './i18n.js'
import { requireSupabase, isSupabaseConfigured, supabaseConfigError } from './supabase.js'
import { createEl } from './utils.js'

const MAX_IMAGE_DIM = 1280
const JPEG_QUALITY = 0.82
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  return `${(kb / 1024).toFixed(1)} MB`
}

function isInsideKarachi(lat, lng) {
  return (
    lat >= KARACHI_BOUNDS.minLat &&
    lat <= KARACHI_BOUNDS.maxLat &&
    lng >= KARACHI_BOUNDS.minLng &&
    lng <= KARACHI_BOUNDS.maxLng
  )
}

function createPickerIcon() {
  const svgNS = 'http://www.w3.org/2000/svg'
  const root = document.createElement('div')
  root.className = 'teardrop-pin-root'
  root.setAttribute('aria-hidden', 'true')

  const svg = document.createElementNS(svgNS, 'svg')
  svg.setAttribute('viewBox', '0 0 32 40')
  svg.setAttribute('width', '32')
  svg.setAttribute('height', '40')
  svg.classList.add('teardrop-pin-svg')

  const path = document.createElementNS(svgNS, 'path')
  path.setAttribute(
    'd',
    'M16 38.5C16 38.5 3.5 23.8 3.5 15a12.5 12.5 0 1 1 25 0c0 8.8-12.5 23.5-12.5 23.5Z'
  )
  path.setAttribute('fill', '#D6A85F')
  path.setAttribute('stroke', '#101820')
  path.setAttribute('stroke-width', '2')
  path.setAttribute('stroke-linejoin', 'round')

  const innerDot = document.createElementNS(svgNS, 'circle')
  innerDot.setAttribute('cx', '16')
  innerDot.setAttribute('cy', '15')
  innerDot.setAttribute('r', '5')
  innerDot.setAttribute('fill', '#101820')

  svg.append(path, innerDot)
  root.appendChild(svg)

  return L.divIcon({
    className: 'status-pin-wrapper',
    html: root,
    iconSize: [32, 40],
    iconAnchor: [16, 39]
  })
}

function generateSafeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close?.()
      }
    } catch {
      // Fallback below for browsers rejecting options or unsupported formats
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url)
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read this photo. Please try a JPG or PNG image.'))
    }
    img.src = url
  })
}

async function compressImageToJpeg(file) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file.')
  }

  const decoded = await decodeImageSource(file)
  const { width, height } = decoded

  if (!width || !height) {
    decoded.cleanup()
    throw new Error('Could not read photo dimensions.')
  }

  let targetW = width
  let targetH = height
  if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
    if (width >= height) {
      targetW = MAX_IMAGE_DIM
      targetH = Math.round((height / width) * MAX_IMAGE_DIM)
    } else {
      targetH = MAX_IMAGE_DIM
      targetW = Math.round((width / height) * MAX_IMAGE_DIM)
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    decoded.cleanup()
    throw new Error('Your browser could not process this photo.')
  }

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, targetW, targetH)
  ctx.drawImage(decoded.source, 0, 0, targetW, targetH)
  decoded.cleanup()

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result)
        else reject(new Error('Could not compress photo to JPEG.'))
      },
      'image/jpeg',
      JPEG_QUALITY
    )
  })

  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('Compressed photo is still larger than 5 MB. Please try another photo.')
  }

  return blob
}

export function initReportView({ onReportCreated, onViewOnMap }) {
  const mount = document.getElementById('reportMount')
  if (!mount) return { onShow() {} }

  mount.textContent = ''

  let selectedType = 'leak'
  let compressedBlob = null
  let previewObjectUrl = null
  let selectedCoords = null
  let pickerMap = null
  let pickerMarker = null
  let isSubmitting = false
  let locStatusKey = 'locPrompt'

  const form = createEl('form', {
    className: 'app-form',
    attrs: { novalidate: 'novalidate' }
  })

  // 1. Issue Type
  const typeGroup = createEl('div', { className: 'form-group' })
  const typeSelectLabel = createEl('label', {
    className: 'form-label',
    attrs: { for: 'reportTypeSelect' },
    text: t('problemType')
  })
  const typeSelect = createEl('select', {
    className: 'select-input',
    attrs: {
      id: 'reportTypeSelect',
      name: 'reportTypeSelect'
    }
  })
  const typeOptions = []
  for (const item of REPORT_TYPES) {
    const option = createEl('option', {
      attrs: { value: item.value },
      text: `${typeLabel(item.value)} — ${item.photoRequired ? t('photoRequiredNote') : t('photoOptionalNote')}`
    })
    if (item.value === selectedType) option.selected = true
    typeSelect.appendChild(option)
    typeOptions.push({ item, option })
  }
  typeGroup.append(typeSelectLabel, typeSelect)

  // 2. Photo Upload
  const photoGroup = createEl('div', { className: 'form-group' })
  const photoLabel = createEl('label', {
    className: 'form-label',
    attrs: { for: 'reportPhotoInput' },
    text: ''
  })
  const photoHint = createEl('p', {
    className: 'field-hint',
    text: t('photoHint')
  })
  const photoInput = createEl('input', {
    className: 'file-input',
    attrs: {
      id: 'reportPhotoInput',
      type: 'file',
      accept: 'image/*'
    }
  })
  const photoStatus = createEl('p', {
    className: 'field-hint',
    attrs: { 'aria-live': 'polite', dir: 'auto' },
    text: ''
  })
  const previewWrap = createEl('div', { className: 'photo-preview-wrap' })
  previewWrap.hidden = true
  const previewImg = createEl('img', {
    className: 'photo-preview-img',
    attrs: { alt: 'Selected report photo preview' }
  })
  const removePhotoBtn = createEl('button', {
    className: 'btn btn-secondary btn-sm',
    attrs: { type: 'button' },
    text: t('removePhoto')
  })
  previewWrap.append(previewImg, removePhotoBtn)
  photoGroup.append(photoLabel, photoHint, photoInput, photoStatus, previewWrap)

  // 3. Location Picker
  const locationGroup = createEl('div', { className: 'form-group' })
  const locHeader = createEl('div', { className: 'location-header' })
  const locTitleEl = createEl('span', { className: 'form-label', text: t('locationLabel') })
  locHeader.appendChild(locTitleEl)
  const gpsBtn = createEl('button', {
    className: 'btn btn-secondary btn-sm',
    attrs: { type: 'button' },
    text: t('useMyLocation')
  })
  locHeader.appendChild(gpsBtn)

  const locStatus = createEl('p', {
    className: 'field-hint',
    attrs: { 'aria-live': 'polite' },
    text: t(locStatusKey)
  })
  const pickerMapEl = createEl('div', {
    className: 'picker-map',
    attrs: { id: 'reportPickerMap', 'aria-label': 'Tap or drag pin to choose report location' }
  })
  locationGroup.append(locHeader, locStatus, pickerMapEl)

  // 4. Description
  const descGroup = createEl('div', { className: 'form-group' })
  const descHeader = createEl('div', { className: 'location-header' })
  const descLabelEl = createEl('label', {
    className: 'form-label',
    attrs: { for: 'reportDescription' },
    text: t('descLabel')
  })
  descHeader.appendChild(descLabelEl)
  const charCount = createEl('span', {
    className: 'char-count',
    attrs: { dir: 'ltr' },
    text: '0 / 400'
  })
  descHeader.appendChild(charCount)

  const descInput = createEl('textarea', {
    className: 'text-input',
    attrs: {
      id: 'reportDescription',
      rows: '3',
      maxlength: '400',
      dir: 'auto',
      placeholder: t('descPlaceholder'),
      required: 'required'
    }
  })
  descGroup.append(descHeader, descInput)

  // 5. Submit & Feedback
  const feedback = createEl('div', {
    className: 'form-feedback',
    attrs: { role: 'status', 'aria-live': 'polite', dir: 'auto' }
  })
  feedback.hidden = true

  const submitBtn = createEl('button', {
    className: 'btn btn-primary btn-lg btn-block',
    attrs: { type: 'submit' },
    text: t('submitReport')
  })

  const successBox = createEl('div', { className: 'success-box' })
  successBox.hidden = true

  form.append(typeGroup, photoGroup, locationGroup, descGroup, feedback, submitBtn)
  mount.append(form, successBox)

  function updatePhotoRequirementLabel() {
    const meta = REPORT_TYPE_MAP[selectedType]
    const label = typeLabel(selectedType)
    photoLabel.textContent = meta?.photoRequired
      ? t('photoLabelRequired', label)
      : t('photoLabelOptional', label)
  }

  function applyTranslations() {
    typeSelectLabel.textContent = t('problemType')
    for (const entry of typeOptions) {
      entry.option.textContent = `${typeLabel(entry.item.value)} — ${
        entry.item.photoRequired ? t('photoRequiredNote') : t('photoOptionalNote')
      }`
    }
    updatePhotoRequirementLabel()
    photoHint.textContent = t('photoHint')
    removePhotoBtn.textContent = t('removePhoto')
    locTitleEl.textContent = t('locationLabel')
    if (!gpsBtn.disabled) gpsBtn.textContent = t('useMyLocation')
    locStatus.textContent = t(locStatusKey)
    descLabelEl.textContent = t('descLabel')
    descInput.setAttribute('placeholder', t('descPlaceholder'))
    if (!isSubmitting) submitBtn.textContent = t('submitReport')
  }

  applyTranslations()
  onLangChange(applyTranslations)

  function showFormError(message) {
    feedback.textContent = message
    feedback.className = 'form-feedback is-error'
    feedback.hidden = false
  }

  function clearFormFeedback() {
    feedback.textContent = ''
    feedback.hidden = true
  }

  function setPin(lat, lng, statusKey) {
    if (!isInsideKarachi(lat, lng)) {
      locStatusKey = 'locOutside'
      locStatus.textContent = t(locStatusKey)
      locStatus.classList.add('is-error')
      return
    }

    selectedCoords = { lat, lng }
    locStatusKey = statusKey || 'locFound'
    locStatus.classList.remove('is-error')
    locStatus.textContent = t(locStatusKey)

    if (!pickerMap) return

    if (!pickerMarker) {
      pickerMarker = L.marker([lat, lng], {
        draggable: true,
        icon: createPickerIcon()
      }).addTo(pickerMap)

      pickerMarker.on('dragend', () => {
        const pos = pickerMarker.getLatLng()
        setPin(pos.lat, pos.lng, 'locAdjusted')
      })
    } else {
      pickerMarker.setLatLng([lat, lng])
    }
  }

  function ensurePickerMap() {
    if (pickerMap) {
      window.setTimeout(() => pickerMap.invalidateSize(), 80)
      return
    }

    pickerMap = L.map(pickerMapEl, {
      zoomControl: true,
      minZoom: 10,
      maxZoom: 18,
      maxBounds: [
        [24.55, 66.55],
        [25.35, 67.65]
      ],
      maxBoundsViscosity: 0.7
    }).setView(KARACHI_CENTER, 12)

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &mdash; Esri, TomTom, Garmin, OpenStreetMap contributors',
        maxZoom: 18
      }
    ).addTo(pickerMap)

    pickerMap.on('click', (event) => {
      setPin(event.latlng.lat, event.latlng.lng, 'locPinned')
    })

    window.addEventListener('resize', () => {
      if (pickerMap) pickerMap.invalidateSize()
    })

    window.setTimeout(() => pickerMap.invalidateSize(), 120)
  }

  function clearPhoto() {
    compressedBlob = null
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl)
      previewObjectUrl = null
    }
    photoInput.value = ''
    photoStatus.textContent = ''
    photoStatus.classList.remove('is-error')
    previewWrap.hidden = true
  }

  typeSelect.addEventListener('change', () => {
    selectedType = typeSelect.value
    updatePhotoRequirementLabel()
    clearFormFeedback()
  })

  descInput.addEventListener('input', () => {
    charCount.textContent = `${descInput.value.length} / 400`
  })

  removePhotoBtn.addEventListener('click', () => {
    clearPhoto()
  })

  photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0]
    if (!file) {
      clearPhoto()
      return
    }

    clearFormFeedback()
    photoStatus.textContent = t('compressingPhoto')
    photoStatus.classList.remove('is-error')
    submitBtn.disabled = true

    try {
      const blob = await compressImageToJpeg(file)
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl)
      compressedBlob = blob
      previewObjectUrl = URL.createObjectURL(blob)
      previewImg.src = previewObjectUrl
      previewWrap.hidden = false
      photoStatus.textContent = `${formatBytes(file.size)} → ${formatBytes(blob.size)} JPEG`
    } catch (err) {
      clearPhoto()
      photoStatus.textContent = err.message || 'Could not process this photo.'
      photoStatus.classList.add('is-error')
    } finally {
      submitBtn.disabled = false
    }
  })

  gpsBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      locStatusKey = 'locDenied'
      locStatus.textContent = t(locStatusKey)
      locStatus.classList.add('is-error')
      return
    }

    gpsBtn.disabled = true
    gpsBtn.classList.add('is-loading')
    gpsBtn.textContent = t('findingLocation')
    locStatus.classList.remove('is-error')
    locStatus.textContent = t('findingLocation')

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gpsBtn.disabled = false
        gpsBtn.classList.remove('is-loading')
        gpsBtn.textContent = t('useMyLocation')
        const { latitude, longitude } = pos.coords
        if (!isInsideKarachi(latitude, longitude)) {
          locStatusKey = 'locOutside'
          locStatus.textContent = t(locStatusKey)
          locStatus.classList.add('is-error')
          return
        }
        setPin(latitude, longitude, 'locFound')
        if (pickerMap) {
          pickerMap.setView([latitude, longitude], 16, { animate: true })
        }
      },
      () => {
        gpsBtn.disabled = false
        gpsBtn.classList.remove('is-loading')
        gpsBtn.textContent = t('useMyLocation')
        locStatusKey = 'locDenied'
        locStatus.textContent = t(locStatusKey)
        locStatus.classList.add('is-error')
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000
      }
    )
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (isSubmitting) return

    clearFormFeedback()
    successBox.hidden = true

    if (!isSupabaseConfigured) {
      showFormError(supabaseConfigError)
      return
    }

    const typeMeta = REPORT_TYPE_MAP[selectedType]
    const description = descInput.value.trim()

    if (typeMeta?.photoRequired && !compressedBlob) {
      showFormError(`Please attach a photo for "${typeLabel(selectedType)}" reports.`)
      return
    }

    if (!selectedCoords) {
      showFormError(t('locPrompt'))
      return
    }

    if (description.length < 3) {
      showFormError('Please write a short description (at least 3 characters).')
      descInput.focus()
      return
    }

    isSubmitting = true
    submitBtn.disabled = true
    submitBtn.classList.add('is-loading')
    submitBtn.textContent = compressedBlob ? t('uploadingPhoto') : t('savingReport')

    try {
      const client = requireSupabase()
      let photoUrl = null

      if (compressedBlob) {
        const filePath = `${generateSafeId()}.jpg`
        const { error: uploadError } = await client.storage
          .from(STORAGE_BUCKET)
          .upload(filePath, compressedBlob, {
            contentType: 'image/jpeg',
            upsert: false
          })

        if (uploadError) {
          throw new Error(`Photo upload failed: ${uploadError.message}`)
        }

        const { data: urlData } = client.storage
          .from(STORAGE_BUCKET)
          .getPublicUrl(filePath)

        photoUrl = urlData?.publicUrl || null
        if (!photoUrl) {
          throw new Error('Could not generate a public photo URL.')
        }
      }

      submitBtn.textContent = t('savingReport')

      const { data, error: insertError } = await client
        .from('reports')
        .insert({
          type: selectedType,
          description,
          latitude: selectedCoords.lat,
          longitude: selectedCoords.lng,
          photo_url: photoUrl,
          status: 'new',
          urgency: null
        })
        .select('*')
        .single()

      if (insertError) {
        throw new Error(`Could not save report: ${insertError.message}`)
      }

      const hasPhoto = Boolean(photoUrl)
      if (hasPhoto) {
        data.urgency = 'pending'
      }

      if (typeof onReportCreated === 'function') {
        onReportCreated(data)
      }

      // Reset form cleanly
      clearPhoto()
      descInput.value = ''
      charCount.textContent = '0 / 400'
      if (pickerMarker && pickerMap) {
        pickerMap.removeLayer(pickerMarker)
        pickerMarker = null
      }
      selectedCoords = null
      locStatusKey = 'locPrompt'
      locStatus.classList.remove('is-error')
      locStatus.textContent = t(locStatusKey)

      successBox.textContent = ''
      const successTitle = createEl('strong', { text: t('reportSuccessTitle') })
      const successBody = createEl('p', { text: t('reportSuccessBody') })
      const urgencyLine = createEl('p', {
        className: 'success-urgency',
        attrs: { 'aria-live': 'polite', dir: 'auto' },
        text: hasPhoto ? t('ratingUrgency') : t('awaitingReviewSaved')
      })
      successBox.append(successTitle, successBody, urgencyLine)

      const actions = createEl('div', { className: 'success-actions' })
      const viewBtn = createEl('button', {
        className: 'btn btn-primary btn-sm',
        attrs: { type: 'button' },
        text: t('floodWarnAction')
      })
      viewBtn.addEventListener('click', () => {
        if (typeof onViewOnMap === 'function') {
          onViewOnMap(data.id)
        }
      })
      const anotherBtn = createEl('button', {
        className: 'btn btn-secondary btn-sm',
        attrs: { type: 'button' },
        text: t('reportAnother')
      })
      anotherBtn.addEventListener('click', () => {
        successBox.hidden = true
      })
      actions.append(viewBtn, anotherBtn)
      successBox.appendChild(actions)
      successBox.hidden = false

      if (hasPhoto) {
        runUrgencyAnalysis(client, data, urgencyLine, onReportCreated)
      }
    } catch (err) {
      showFormError(err.message || 'Could not submit your report. Please try again.')
    } finally {
      isSubmitting = false
      submitBtn.disabled = false
      submitBtn.classList.remove('is-loading')
      submitBtn.textContent = t('submitReport')
    }
  })

  return {
    onShow() {
      ensurePickerMap()
    }
  }
}

const ANALYZE_TIMEOUT_MS = 25000

async function runUrgencyAnalysis(client, report, statusEl, onReportUpdated) {
  let timer = null

  try {
    const timeoutPromise = new Promise((_, reject) => {
      timer = window.setTimeout(
        () => reject(new Error('Urgency check timed out')),
        ANALYZE_TIMEOUT_MS
      )
    })

    const invokePromise = client.functions.invoke('analyze-report', {
      body: { reportId: report.id }
    })

    const { data, error } = await Promise.race([invokePromise, timeoutPromise])

    if (error) {
      throw new Error(error.message || 'Urgency service unavailable')
    }

    if (data?.report && data.report.urgency && data.report.urgency !== 'pending') {
      const updated = data.report
      const label = urgencyLabel(updated.urgency)
      const reasonPart = updated.ai_reason ? ` — ${updated.ai_reason}` : ''
      statusEl.textContent = `${label}${reasonPart}`
      if (typeof onReportUpdated === 'function') {
        onReportUpdated(updated)
      }
      return
    }

    throw new Error(data?.error || 'Could not rate photo')
  } catch {
    statusEl.textContent = t('awaitingReviewSaved')
    if (typeof onReportUpdated === 'function') {
      onReportUpdated({ ...report, urgency: null, _onlyIfPending: true })
    }
  } finally {
    if (timer) window.clearTimeout(timer)
  }
}
