import {
  KARACHI_TOWNS,
  REPORT_STATUSES
} from './config.js'
import { t, typeLabel, statusLabel, urgencyLabel, onLangChange } from './i18n.js'
import {
  requireSupabase,
  isSupabaseConfigured,
  supabaseConfigError
} from './supabase.js'
import { createEl, timeAgo } from './utils.js'

function isInvalidPinError(error) {
  if (!error) return false
  return error.code === '42501' || String(error.message || '').toLowerCase().includes('invalid crew pin')
}

export function initCrewView({ getReports, onReportUpdated }) {
  const mount = document.getElementById('crewMount')
  if (!mount) return { onShow() {}, onReportsChanged() {} }

  mount.textContent = ''

  // PIN lives strictly in memory while unlocked (never saved to localStorage/sessionStorage)
  let unlockedPin = null
  let activeSubTab = 'reports'
  let reportFilter = 'all'
  let tankerTownFilter = ''
  let queueRows = []
  let isLoadingQueue = false
  let hasLoadedQueueOnce = false

  // --- PIN Gate ---
  const gateForm = createEl('form', {
    className: 'app-form',
    attrs: { autocomplete: 'off', novalidate: 'novalidate' }
  })
  const gateHintEl = createEl('p', {
    className: 'field-hint',
    text: t('crewPinHint')
  })
  gateForm.appendChild(gateHintEl)

  const pinGroup = createEl('div', { className: 'form-group' })
  const pinLabelEl = createEl('label', {
    className: 'form-label',
    attrs: { for: 'crewPinInput' },
    text: t('crewPinLabel')
  })
  const pinInput = createEl('input', {
    className: 'text-input',
    attrs: {
      id: 'crewPinInput',
      type: 'password',
      inputmode: 'text',
      autocomplete: 'off',
      dir: 'ltr',
      placeholder: t('crewPinPlaceholder'),
      required: 'required'
    }
  })
  pinGroup.append(pinLabelEl, pinInput)

  const gateError = createEl('div', {
    className: 'form-feedback is-error',
    attrs: { role: 'alert', dir: 'auto' }
  })
  gateError.hidden = true

  const unlockBtn = createEl('button', {
    className: 'btn btn-primary btn-lg btn-block',
    attrs: { type: 'submit' },
    text: t('unlockCrew')
  })

  gateForm.append(pinGroup, gateError, unlockBtn)

  // --- Unlocked Console ---
  const consoleWrap = createEl('div', { className: 'crew-console' })
  consoleWrap.hidden = true

  const toolbar = createEl('div', { className: 'crew-toolbar' })
  const subTabs = createEl('div', {
    className: 'crew-subtabs',
    attrs: { role: 'tablist', 'aria-label': 'Crew sections' }
  })
  const reportsTabBtn = createEl('button', {
    className: 'filter-btn is-active',
    attrs: { type: 'button', role: 'tab', 'aria-selected': 'true' },
    text: t('crewTabReports')
  })
  const tankersTabBtn = createEl('button', {
    className: 'filter-btn',
    attrs: { type: 'button', role: 'tab', 'aria-selected': 'false' },
    text: t('crewTabTankers')
  })
  subTabs.append(reportsTabBtn, tankersTabBtn)

  const toolbarActions = createEl('div', { className: 'crew-toolbar-actions' })
  const refreshBtn = createEl('button', {
    className: 'btn btn-secondary btn-sm',
    attrs: { type: 'button' },
    text: t('refresh')
  })
  const lockBtn = createEl('button', {
    className: 'btn btn-secondary btn-sm',
    attrs: { type: 'button' },
    text: t('lock')
  })
  toolbarActions.append(refreshBtn, lockBtn)
  toolbar.append(subTabs, toolbarActions)

  const consoleBanner = createEl('div', {
    className: 'form-feedback',
    attrs: { role: 'status', 'aria-live': 'polite', dir: 'auto' }
  })
  consoleBanner.hidden = true

  // Reports Sub-view
  const reportsPane = createEl('div', { className: 'crew-pane' })
  const reportFilterGroup = createEl('div', {
    className: 'filter-group',
    attrs: { role: 'group', 'aria-label': 'Filter crew reports' }
  })
  const filterDefs = [
    { value: 'all', key: 'filterAll' },
    { value: 'new', key: 'countNew' },
    { value: 'in_progress', key: 'countProgress' },
    { value: 'fixed', key: 'countFixed' }
  ]
  const reportFilterBtns = filterDefs.map((def) => {
    const btn = createEl('button', {
      className: `filter-btn${def.value === reportFilter ? ' is-active' : ''}`,
      attrs: { type: 'button' },
      text: t(def.key)
    })
    btn.addEventListener('click', () => {
      reportFilter = def.value
      for (const entry of reportFilterBtns) {
        entry.btn.classList.toggle('is-active', entry.def.value === reportFilter)
      }
      renderReportsList()
    })
    reportFilterGroup.appendChild(btn)
    return { def, btn }
  })

  const reportsList = createEl('div', { className: 'crew-list' })
  reportsPane.append(reportFilterGroup, reportsList)

  // Tanker Queue Sub-view
  const tankersPane = createEl('div', { className: 'crew-pane' })
  tankersPane.hidden = true

  const townFilterGroup = createEl('div', { className: 'crew-town-bar' })
  const townSelect = createEl('select', {
    className: 'select-input',
    attrs: { 'aria-label': 'Filter waiting tanker queue by town' }
  })
  const allTownsOpt = createEl('option', {
    attrs: { value: '' },
    text: t('allWaitingTowns')
  })
  townSelect.appendChild(allTownsOpt)
  for (const town of KARACHI_TOWNS) {
    townSelect.appendChild(createEl('option', { attrs: { value: town }, text: town }))
  }
  const deliverSelectedBtn = createEl('button', {
    className: 'btn btn-accent btn-sm',
    attrs: { type: 'button' },
    text: ''
  })
  deliverSelectedBtn.hidden = true
  townFilterGroup.append(townSelect, deliverSelectedBtn)

  const queueList = createEl('div', { className: 'crew-list' })
  tankersPane.append(townFilterGroup, queueList)

  consoleWrap.append(toolbar, consoleBanner, reportsPane, tankersPane)
  mount.append(gateForm, consoleWrap)

  function applyTranslations() {
    gateHintEl.textContent = t('crewPinHint')
    pinLabelEl.textContent = t('crewPinLabel')
    pinInput.setAttribute('placeholder', t('crewPinPlaceholder'))
    if (!unlockBtn.disabled) unlockBtn.textContent = t('unlockCrew')
    reportsTabBtn.textContent = t('crewTabReports')
    tankersTabBtn.textContent = t('crewTabTankers')
    refreshBtn.textContent = t('refresh')
    lockBtn.textContent = t('lock')
    allTownsOpt.textContent = t('allWaitingTowns')
    for (const entry of reportFilterBtns) {
      entry.btn.textContent = t(entry.def.key)
    }
    if (unlockedPin) {
      renderReportsList()
      renderTankerQueue()
    }
  }

  onLangChange(applyTranslations)

  function showBanner(message, type = 'error') {
    consoleBanner.textContent = message
    consoleBanner.className =
      type === 'success' ? 'form-feedback is-success' : 'form-feedback is-error'
    consoleBanner.hidden = false
  }

  function clearBanner() {
    consoleBanner.textContent = ''
    consoleBanner.hidden = true
  }

  function lockConsole(message = null) {
    unlockedPin = null
    queueRows = []
    hasLoadedQueueOnce = false
    pinInput.value = ''
    reportsList.textContent = ''
    queueList.textContent = ''
    clearBanner()
    consoleWrap.hidden = true
    gateForm.hidden = false

    if (message) {
      gateError.textContent = message
      gateError.hidden = false
    } else {
      gateError.hidden = true
    }
  }

  function setSubTab(tab) {
    activeSubTab = tab
    const isReports = tab === 'reports'
    reportsPane.hidden = !isReports
    tankersPane.hidden = isReports

    reportsTabBtn.classList.toggle('is-active', isReports)
    reportsTabBtn.setAttribute('aria-selected', String(isReports))
    tankersTabBtn.classList.toggle('is-active', !isReports)
    tankersTabBtn.setAttribute('aria-selected', String(!isReports))

    clearBanner()
    if (!isReports && unlockedPin && !hasLoadedQueueOnce) {
      loadTankerQueue()
    }
  }

  function renderReportsList() {
    if (!unlockedPin) return
    reportsList.textContent = ''

    const allReports = typeof getReports === 'function' ? getReports() : []
    const visible =
      reportFilter === 'all'
        ? allReports
        : allReports.filter((r) => r.status === reportFilter)

    if (visible.length === 0) {
      reportsList.appendChild(
        createEl('p', {
          className: 'empty-state',
          text: allReports.length === 0 ? t('noReportsDb') : t('noReportsMatch')
        })
      )
      return
    }

    for (const report of visible) {
      const tLabel = typeLabel(report.type)
      const sLabel = statusLabel(report.status)
      const uLabel = urgencyLabel(report.urgency)

      const card = createEl('article', { className: 'crew-card' })
      const top = createEl('div', { className: 'crew-card-top' })
      top.append(
        createEl('strong', { className: 'crew-card-title', text: tLabel }),
        createEl('span', {
          className: 'crew-status-text',
          text: `${t('statusPrefix')}: ${sLabel}`
        })
      )

      const meta = createEl('p', {
        className: 'popup-meta',
        text: report.is_demo
          ? `${uLabel} · ${timeAgo(report.created_at)} · ${t('demoData')}`
          : `${uLabel} · ${timeAgo(report.created_at)}`
      })

      const desc = createEl('p', {
        className: 'crew-card-desc',
        attrs: { dir: 'auto' },
        text: report.description || ''
      })

      const controls = createEl('div', { className: 'crew-card-actions' })
      const select = createEl('select', {
        className: 'select-input select-sm',
        attrs: { 'aria-label': `Set status for ${tLabel}` }
      })
      for (const st of REPORT_STATUSES) {
        const opt = createEl('option', {
          attrs: { value: st.value },
          text: statusLabel(st.value)
        })
        if (st.value === report.status) opt.selected = true
        select.appendChild(opt)
      }

      const saveBtn = createEl('button', {
        className: 'btn btn-primary btn-sm',
        attrs: { type: 'button' },
        text: t('updateStatus')
      })

      saveBtn.addEventListener('click', async () => {
        if (!unlockedPin) return
        const nextStatus = select.value
        if (nextStatus === report.status) {
          showBanner(`${t('statusPrefix')}: ${sLabel}`, 'success')
          return
        }

        clearBanner()
        saveBtn.disabled = true
        saveBtn.classList.add('is-loading')
        saveBtn.textContent = t('saving')

        try {
          const client = requireSupabase()
          const { data, error } = await client.rpc('crew_update_report_status', {
            p_pin: unlockedPin,
            p_report_id: report.id,
            p_status: nextStatus
          })

          if (error) {
            if (isInvalidPinError(error)) {
              lockConsole('Crew PIN was rejected. Please unlock again.')
              return
            }
            throw new Error(`Could not update status: ${error.message}`)
          }

          if (data && typeof onReportUpdated === 'function') {
            onReportUpdated(data)
          }
          showBanner(`${tLabel} → ${statusLabel(nextStatus)}`, 'success')
          renderReportsList()
        } catch (err) {
          showBanner(err.message || 'Could not update report status.', 'error')
        } finally {
          saveBtn.disabled = false
          saveBtn.classList.remove('is-loading')
          saveBtn.textContent = t('updateStatus')
        }
      })

      controls.append(select, saveBtn)
      card.append(top, meta, desc, controls)
      reportsList.appendChild(card)
    }
  }

  async function deliverNextInTown(town, triggerBtn = null) {
    if (!unlockedPin || !town) return
    clearBanner()

    if (triggerBtn) {
      triggerBtn.disabled = true
      triggerBtn.classList.add('is-loading')
      triggerBtn.textContent = t('delivering')
    }

    try {
      const client = requireSupabase()
      const { data, error } = await client.rpc('crew_deliver_next_tanker', {
        p_pin: unlockedPin,
        p_town: town
      })

      if (error) {
        if (isInvalidPinError(error)) {
          lockConsole('Crew PIN was rejected. Please unlock again.')
          return
        }
        throw new Error(`Could not deliver tanker: ${error.message}`)
      }

      if (!data?.delivered) {
        showBanner(t('noWaitingTown', town), 'success')
      } else {
        const shortRef = String(data.ticket_id || '').slice(0, 8).toUpperCase()
        showBanner(
          `Delivered ${shortRef} (${data.size_gal} gal) in ${data.town}. ${data.remaining_waiting} waiting.`,
          'success'
        )
      }

      await loadTankerQueue()
    } catch (err) {
      showBanner(err.message || 'Could not mark tanker delivered.', 'error')
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false
        triggerBtn.classList.remove('is-loading')
        triggerBtn.textContent = t('deliverNextIn', town)
      }
    }
  }

  function renderTankerQueue() {
    if (!unlockedPin) return
    queueList.textContent = ''

    if (tankerTownFilter) {
      deliverSelectedBtn.hidden = queueRows.length === 0
      deliverSelectedBtn.textContent = t('deliverNextIn', tankerTownFilter)
    } else {
      deliverSelectedBtn.hidden = true
    }

    if (isLoadingQueue) {
      queueList.appendChild(
        createEl('p', { className: 'empty-state', text: t('loadingQueue') })
      )
      return
    }

    if (queueRows.length === 0) {
      queueList.appendChild(
        createEl('p', {
          className: 'empty-state',
          text: tankerTownFilter ? t('noWaitingTown', tankerTownFilter) : t('noWaitingAny')
        })
      )
      return
    }

    const grouped = new Map()
    for (const row of queueRows) {
      if (!grouped.has(row.town)) grouped.set(row.town, [])
      grouped.get(row.town).push(row)
    }

    for (const [town, items] of grouped.entries()) {
      const groupWrap = createEl('div', { className: 'crew-town-group' })
      const groupHeader = createEl('div', { className: 'crew-town-header' })
      groupHeader.append(
        createEl('strong', {
          className: 'crew-town-title',
          text: t('waitingCount', town, items.length)
        })
      )

      if (!tankerTownFilter) {
        const dispatchBtn = createEl('button', {
          className: 'btn btn-accent btn-sm',
          attrs: { type: 'button' },
          text: t('deliverNextIn', town)
        })
        dispatchBtn.addEventListener('click', () => {
          deliverNextInTown(town, dispatchBtn)
        })
        groupHeader.appendChild(dispatchBtn)
      }

      groupWrap.appendChild(groupHeader)

      for (const row of items) {
        const shortRef = String(row.ticket_id || '').slice(0, 8).toUpperCase()
        const card = createEl('article', { className: 'crew-card' })
        const top = createEl('div', { className: 'crew-card-top' })
        top.append(
          createEl('strong', {
            className: 'crew-card-title',
            attrs: { dir: 'auto' },
            text: `#${row.queue_position} · ${row.name}`
          }),
          createEl('span', {
            className: 'crew-status-text',
            attrs: { dir: 'ltr' },
            text: `${row.size_gal} gal`
          })
        )
        const meta = createEl('p', {
          className: 'popup-meta',
          attrs: { dir: 'ltr' },
          text: `${row.phone} · ${shortRef} · ${timeAgo(row.created_at)}${row.is_demo ? ` · ${t('demoData')}` : ''}`
        })
        card.append(top, meta)
        groupWrap.appendChild(card)
      }

      queueList.appendChild(groupWrap)
    }
  }

  async function loadTankerQueue() {
    if (!unlockedPin) return
    isLoadingQueue = true
    renderTankerQueue()

    try {
      const client = requireSupabase()
      const { data, error } = await client.rpc('crew_list_tanker_queue', {
        p_pin: unlockedPin,
        p_town: tankerTownFilter || null
      })

      if (error) {
        if (isInvalidPinError(error)) {
          lockConsole('Crew PIN was rejected. Please unlock again.')
          return
        }
        throw new Error(`Could not load tanker queue: ${error.message}`)
      }

      queueRows = Array.isArray(data) ? data : []
      hasLoadedQueueOnce = true
    } catch (err) {
      queueRows = []
      showBanner(err.message || 'Could not load tanker queue.', 'error')
    } finally {
      isLoadingQueue = false
      renderTankerQueue()
    }
  }

  reportsTabBtn.addEventListener('click', () => setSubTab('reports'))
  tankersTabBtn.addEventListener('click', () => setSubTab('tankers'))

  townSelect.addEventListener('change', () => {
    tankerTownFilter = townSelect.value
    clearBanner()
    loadTankerQueue()
  })

  deliverSelectedBtn.addEventListener('click', () => {
    if (tankerTownFilter) {
      deliverNextInTown(tankerTownFilter, deliverSelectedBtn)
    }
  })

  refreshBtn.addEventListener('click', () => {
    clearBanner()
    if (activeSubTab === 'reports') {
      renderReportsList()
    } else {
      loadTankerQueue()
    }
  })

  lockBtn.addEventListener('click', () => {
    lockConsole()
  })

  gateForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    gateError.hidden = true

    if (!isSupabaseConfigured) {
      gateError.textContent = supabaseConfigError
      gateError.hidden = false
      return
    }

    const candidatePin = pinInput.value.trim()
    if (!candidatePin) {
      gateError.textContent = 'Please enter the crew PIN.'
      gateError.hidden = false
      pinInput.focus()
      return
    }

    unlockBtn.disabled = true
    unlockBtn.classList.add('is-loading')
    unlockBtn.textContent = t('checkingPin')

    try {
      const client = requireSupabase()
      const { data, error } = await client.rpc('crew_verify_pin', {
        p_pin: candidatePin
      })

      if (error) {
        throw new Error(`Could not verify PIN: ${error.message}`)
      }

      if (data !== true) {
        gateError.textContent = 'Incorrect crew PIN. Please try again.'
        gateError.hidden = false
        pinInput.select()
        return
      }

      unlockedPin = candidatePin
      pinInput.value = ''
      gateForm.hidden = true
      consoleWrap.hidden = false
      clearBanner()
      renderReportsList()
      if (activeSubTab === 'tankers') {
        await loadTankerQueue()
      }
    } catch (err) {
      gateError.textContent = err.message || 'Could not verify crew PIN.'
      gateError.hidden = false
    } finally {
      unlockBtn.disabled = false
      unlockBtn.classList.remove('is-loading')
      unlockBtn.textContent = t('unlockCrew')
    }
  })

  return {
    onShow() {
      if (unlockedPin) {
        if (activeSubTab === 'reports') renderReportsList()
        else loadTankerQueue()
      }
    },
    onReportsChanged() {
      if (unlockedPin && activeSubTab === 'reports') {
        renderReportsList()
      }
    }
  }
}
