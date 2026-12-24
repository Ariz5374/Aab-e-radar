import {
  KARACHI_TOWNS,
  TANKER_SIZES,
  TANKER_TICKET_STORAGE_KEY
} from './config.js'
import { t, onLangChange } from './i18n.js'
import {
  requireSupabase,
  isSupabaseConfigured,
  supabaseConfigError
} from './supabase.js'
import { createEl, timeAgo } from './utils.js'

const POLL_INTERVAL_MS = 5000

function readSavedTicketId() {
  try {
    return window.localStorage.getItem(TANKER_TICKET_STORAGE_KEY) || null
  } catch {
    return null
  }
}

function saveTicketId(ticketId) {
  try {
    if (ticketId) {
      window.localStorage.setItem(TANKER_TICKET_STORAGE_KEY, ticketId)
    } else {
      window.localStorage.removeItem(TANKER_TICKET_STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function initTankerView() {
  const mount = document.getElementById('tankerMount')
  if (!mount) return

  mount.textContent = ''

  let activeTicketId = null
  let lastTicketData = null
  let lastTicketPosition = null
  let pollTimer = null
  let isSubmitting = false

  // --- Ticket Card ---
  const ticketWrap = createEl('div', { className: 'ticket-panel' })
  ticketWrap.hidden = true

  const ticketHeadline = createEl('h3', { className: 'ticket-headline', text: '' })
  const ticketRank = createEl('p', {
    className: 'ticket-rank',
    attrs: { dir: 'ltr' },
    text: ''
  })
  const ticketMeta = createEl('p', { className: 'ticket-meta', text: '' })
  const ticketStatusNote = createEl('p', {
    className: 'field-hint',
    attrs: { 'aria-live': 'polite' },
    text: ''
  })
  const ticketError = createEl('div', {
    className: 'form-feedback is-error',
    attrs: { role: 'alert', dir: 'auto' }
  })
  ticketError.hidden = true

  const ticketActions = createEl('div', { className: 'success-actions' })
  const refreshBtn = createEl('button', {
    className: 'btn btn-secondary btn-sm',
    attrs: { type: 'button' },
    text: t('refreshPosition')
  })
  const newRequestBtn = createEl('button', {
    className: 'btn btn-primary btn-sm',
    attrs: { type: 'button' },
    text: t('requestAnotherTanker')
  })
  ticketActions.append(refreshBtn, newRequestBtn)
  ticketWrap.append(
    ticketHeadline,
    ticketRank,
    ticketMeta,
    ticketStatusNote,
    ticketError,
    ticketActions
  )

  // --- Request Form ---
  const form = createEl('form', {
    className: 'app-form',
    attrs: { novalidate: 'novalidate' }
  })

  const nameGroup = createEl('div', { className: 'form-group' })
  const nameLabelEl = createEl('label', {
    className: 'form-label',
    attrs: { for: 'tankerName' },
    text: t('fullName')
  })
  const nameInput = createEl('input', {
    className: 'text-input',
    attrs: {
      id: 'tankerName',
      type: 'text',
      maxlength: '80',
      autocomplete: 'name',
      dir: 'auto',
      placeholder: t('namePlaceholder'),
      required: 'required'
    }
  })
  nameGroup.append(nameLabelEl, nameInput)

  const phoneGroup = createEl('div', { className: 'form-group' })
  const phoneLabelEl = createEl('label', {
    className: 'form-label',
    attrs: { for: 'tankerPhone' },
    text: t('phoneLabel')
  })
  const phoneInput = createEl('input', {
    className: 'text-input',
    attrs: {
      id: 'tankerPhone',
      type: 'tel',
      maxlength: '20',
      autocomplete: 'tel',
      dir: 'ltr',
      placeholder: '03XX-XXXXXXX',
      required: 'required'
    }
  })
  const phoneHintEl = createEl('p', {
    className: 'field-hint',
    text: t('phoneHint')
  })
  phoneGroup.append(phoneLabelEl, phoneInput, phoneHintEl)

  const townGroup = createEl('div', { className: 'form-group' })
  const townLabelEl = createEl('label', {
    className: 'form-label',
    attrs: { for: 'tankerTown' },
    text: t('townLabel')
  })
  const townSelect = createEl('select', {
    className: 'select-input',
    attrs: { id: 'tankerTown', required: 'required' }
  })
  const defaultTownOption = createEl('option', {
    attrs: { value: '' },
    text: t('selectTown')
  })
  townSelect.appendChild(defaultTownOption)
  for (const town of KARACHI_TOWNS) {
    townSelect.appendChild(createEl('option', { attrs: { value: town }, text: town }))
  }
  townGroup.append(townLabelEl, townSelect)

  const sizeGroup = createEl('div', { className: 'form-group' })
  const sizeLabelEl = createEl('label', {
    className: 'form-label',
    attrs: { for: 'tankerSize' },
    text: t('sizeLabel')
  })
  const sizeSelect = createEl('select', {
    className: 'select-input',
    attrs: { id: 'tankerSize', dir: 'ltr', required: 'required' }
  })
  for (const size of TANKER_SIZES) {
    sizeSelect.appendChild(
      createEl('option', {
        attrs: { value: String(size.value) },
        text: size.label
      })
    )
  }
  sizeGroup.append(sizeLabelEl, sizeSelect)

  const formFeedback = createEl('div', {
    className: 'form-feedback is-error',
    attrs: { role: 'alert', dir: 'auto' }
  })
  formFeedback.hidden = true

  const submitBtn = createEl('button', {
    className: 'btn btn-accent btn-lg btn-block',
    attrs: { type: 'submit' },
    text: t('joinQueue')
  })

  form.append(nameGroup, phoneGroup, townGroup, sizeGroup, formFeedback, submitBtn)

  const loadingLine = createEl('p', {
    className: 'empty-state',
    text: t('checkingSavedTicket')
  })
  loadingLine.hidden = true

  mount.append(loadingLine, ticketWrap, form)

  function stopPolling() {
    if (pollTimer) {
      window.clearInterval(pollTimer)
      pollTimer = null
    }
  }

  function startPolling() {
    stopPolling()
    pollTimer = window.setInterval(() => {
      if (activeTicketId) {
        fetchTicketStatus(activeTicketId, { silent: true })
      }
    }, POLL_INTERVAL_MS)
  }

  function showForm() {
    stopPolling()
    activeTicketId = null
    lastTicketData = null
    lastTicketPosition = null
    ticketWrap.hidden = true
    loadingLine.hidden = true
    form.hidden = false
  }

  function renderTicket(ticket) {
    lastTicketData = ticket
    loadingLine.hidden = true
    form.hidden = true
    ticketWrap.hidden = false
    ticketError.hidden = true

    const shortRef = String(ticket.ticket_id || '').slice(0, 8).toUpperCase()
    const isDelivered = ticket.status === 'delivered'

    ticketWrap.classList.toggle('is-delivered', isDelivered)

    if (isDelivered) {
      stopPolling()
      const wasWaiting = lastTicketPosition !== null
      lastTicketPosition = null
      ticketHeadline.textContent = t('tankerDeliveredTitle')
      ticketRank.setAttribute('dir', 'auto')
      ticketRank.textContent = t('tankerCompletedFor', ticket.town)
      if (wasWaiting) {
        ticketRank.classList.remove('is-updated')
        void ticketRank.offsetWidth
        ticketRank.classList.add('is-updated')
      }
      ticketMeta.textContent = `${shortRef} · ${ticket.size_gal} gal · ${ticket.delivered_at ? timeAgo(ticket.delivered_at) : 'now'}`
      ticketStatusNote.textContent = t('tankerDeliveredHint')
    } else {
      const nextPos = Number(ticket.position)
      const rankChanged = lastTicketPosition !== null && lastTicketPosition !== nextPos
      lastTicketPosition = nextPos
      ticketHeadline.textContent = t('tankerQueueHeadline', ticket.position, ticket.town)
      ticketRank.setAttribute('dir', 'ltr')
      ticketRank.textContent = `#${ticket.position}`
      if (rankChanged) {
        ticketRank.classList.remove('is-updated')
        void ticketRank.offsetWidth
        ticketRank.classList.add('is-updated')
      }
      ticketMeta.textContent = t(
        'tankerMeta',
        shortRef,
        ticket.size_gal,
        ticket.total_waiting,
        ticket.town,
        ticket.is_demo
      )
      ticketStatusNote.textContent = t('tankerAutoRefresh')
    }
  }

  function applyTranslations() {
    nameLabelEl.textContent = t('fullName')
    nameInput.setAttribute('placeholder', t('namePlaceholder'))
    phoneLabelEl.textContent = t('phoneLabel')
    phoneHintEl.textContent = t('phoneHint')
    townLabelEl.textContent = t('townLabel')
    defaultTownOption.textContent = t('selectTown')
    sizeLabelEl.textContent = t('sizeLabel')
    if (!isSubmitting) submitBtn.textContent = t('joinQueue')
    if (!refreshBtn.disabled) refreshBtn.textContent = t('refreshPosition')
    newRequestBtn.textContent = t('requestAnotherTanker')
    loadingLine.textContent = t('checkingSavedTicket')
    if (lastTicketData && !ticketWrap.hidden) {
      renderTicket(lastTicketData)
    }
  }

  onLangChange(applyTranslations)

  async function fetchTicketStatus(ticketId, { silent = false } = {}) {
    if (!isSupabaseConfigured) {
      ticketError.textContent = supabaseConfigError
      ticketError.hidden = false
      return
    }

    if (!silent) {
      refreshBtn.disabled = true
      refreshBtn.classList.add('is-loading')
      refreshBtn.textContent = t('refreshing')
    }

    try {
      const client = requireSupabase()
      const { data, error } = await client.rpc('get_tanker_position', {
        p_ticket_id: ticketId
      })

      if (error) {
        throw new Error(`Could not check queue position: ${error.message}`)
      }

      if (!data || !data.found) {
        saveTicketId(null)
        showForm()
        formFeedback.textContent = 'Your saved ticket was not found. You can submit a new request.'
        formFeedback.hidden = false
        return
      }

      activeTicketId = data.ticket_id
      renderTicket(data)

      if (data.status === 'waiting' && !pollTimer) {
        startPolling()
      }
    } catch (err) {
      if (ticketWrap.hidden) {
        loadingLine.hidden = true
        form.hidden = false
        formFeedback.textContent = err.message || 'Could not reach Supabase.'
        formFeedback.hidden = false
      } else {
        ticketError.textContent = err.message || 'Could not refresh queue position.'
        ticketError.hidden = false
      }
    } finally {
      if (!silent) {
        refreshBtn.disabled = false
        refreshBtn.classList.remove('is-loading')
        refreshBtn.textContent = t('refreshPosition')
      }
    }
  }

  refreshBtn.addEventListener('click', () => {
    if (activeTicketId) {
      fetchTicketStatus(activeTicketId, { silent: false })
    }
  })

  newRequestBtn.addEventListener('click', () => {
    saveTicketId(null)
    formFeedback.hidden = true
    showForm()
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (isSubmitting) return

    formFeedback.hidden = true

    if (!isSupabaseConfigured) {
      formFeedback.textContent = supabaseConfigError
      formFeedback.hidden = false
      return
    }

    const name = nameInput.value.trim()
    const phone = phoneInput.value.trim()
    const town = townSelect.value
    const sizeGal = Number(sizeSelect.value)

    if (name.length < 2) {
      formFeedback.textContent = 'Please enter your name (at least 2 characters).'
      formFeedback.hidden = false
      nameInput.focus()
      return
    }

    if (phone.length < 7) {
      formFeedback.textContent = 'Please enter a valid phone number.'
      formFeedback.hidden = false
      phoneInput.focus()
      return
    }

    if (!town) {
      formFeedback.textContent = 'Please select your Karachi town.'
      formFeedback.hidden = false
      townSelect.focus()
      return
    }

    isSubmitting = true
    submitBtn.disabled = true
    submitBtn.classList.add('is-loading')
    submitBtn.textContent = t('submittingRequest')

    try {
      const client = requireSupabase()
      const { data, error } = await client.rpc('create_tanker_request', {
        p_name: name,
        p_phone: phone,
        p_town: town,
        p_size_gal: sizeGal
      })

      if (error) {
        throw new Error(`Could not submit tanker request: ${error.message}`)
      }

      if (!data?.ticket_id) {
        throw new Error('Server did not return a ticket ID.')
      }

      saveTicketId(data.ticket_id)
      activeTicketId = data.ticket_id
      nameInput.value = ''
      phoneInput.value = ''
      townSelect.value = ''

      renderTicket(data)
      startPolling()
    } catch (err) {
      formFeedback.textContent = err.message || 'Could not join tanker queue. Please try again.'
      formFeedback.hidden = false
    } finally {
      isSubmitting = false
      submitBtn.disabled = false
      submitBtn.classList.remove('is-loading')
      submitBtn.textContent = t('joinQueue')
    }
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && activeTicketId && lastTicketData?.status === 'waiting') {
      fetchTicketStatus(activeTicketId, { silent: true })
    }
  })

  // Restore saved ticket on load
  const savedTicketId = readSavedTicketId()
  if (savedTicketId) {
    form.hidden = true
    loadingLine.hidden = false
    fetchTicketStatus(savedTicketId, { silent: true })
  }
}
