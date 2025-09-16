(async function () {
  const { dqs, showAlert, isValidIPv4, ensurePrefix, normalizeStatus, badge, formatDate } = window.Utils;
  const { fetchAPs, fetchOne, createAP, updateAP, deleteAP } = window.API;
  const { MONITOR_RECENT_MS, MONITOR_POLL_MS } = window.APP_CONFIG;

  const apStatusSel = dqs('#apStatus');
  const statusHelp = dqs('#statusHelp');

  const ACK_KEY = 'monitorAckTs'; // timestamp (ms) del último "visto"
  let editingAp = null; // AP en edición
  let monitorTimer = null;

  function initTooltips() {
    if (!window.bootstrap || !bootstrap.Tooltip) return;
    const nodes = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    nodes.forEach(el => bootstrap.Tooltip.getOrCreateInstance(el));
  }

  function parseDateSafe(iso) {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }

  function getAckTs() {
    const v = localStorage.getItem(ACK_KEY);
    const n = v ? parseInt(v, 10) : 0;
    return Number.isFinite(n) ? n : 0;
  }

  function setAckNow() {
    localStorage.setItem(ACK_KEY, String(Date.now()));
  }

  async function updateMonitorIndicator() {
    const btn = dqs('#monitorBtn');
    const badgeEl = dqs('#monitorBadge');
    if (!btn || !badgeEl) return;

    try {
      const list = await fetchAPs();
      const now = Date.now();
      const ack = getAckTs();

      let recentCount = 0;

      for (const ap of list) {
        if (!Array.isArray(ap.statusHistory)) continue;
        for (const item of ap.statusHistory) {
          const d = parseDateSafe(item.date);
          if (!d) continue;
          const t = d.getTime();
          // Cuenta SOLO eventos recientes que ocurrieron DESPUÉS de haberlos "visto"
          if (t > ack && (now - t) <= MONITOR_RECENT_MS) {
            recentCount++;
          }
        }
      }

      // Reset a estilo original
      btn.classList.remove('btn-danger', 'btn-warning');
      btn.classList.add('btn-outline-light');
      badgeEl.classList.add('d-none');

      if (recentCount > 0) {
        // Hay novedades desde el último "visto": alertar
        btn.classList.remove('btn-outline-light');
        btn.classList.add('btn-danger');
        badgeEl.classList.remove('d-none');
        btn.setAttribute(
          'title',
          `¡${recentCount} evento(s) nuevo(s) en los últimos ${Math.round(MONITOR_RECENT_MS/60000)} min!`
        );
      } else {
        // Nada nuevo: apariencia original
        btn.setAttribute('title', 'Abrir monitoreo');
      }

      // Actualiza/crea tooltip
      if (window.bootstrap && bootstrap.Tooltip) {
        const tip = bootstrap.Tooltip.getOrCreateInstance(btn);
        tip.setContent && tip.setContent({ '.tooltip-inner': btn.getAttribute('title') });
      }
    } catch {
      // silencio en caso de error de red
    }
  }

  function startMonitorPolling() {
    if (monitorTimer) clearInterval(monitorTimer);
    monitorTimer = setInterval(updateMonitorIndicator, MONITOR_POLL_MS);
  }

  async function renderTable() {
    const tbody = dqs('#apTbody');
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-body-secondary">Cargando…</td></tr>`;
    try {
      const rows = await fetchAPs();
      if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-body-secondary">Sin registros</td></tr>`;
        initTooltips();
        return;
      }
      tbody.innerHTML = rows.map(ap => `
        <tr data-id="${ap.id}">
          <td class="fw-medium">${ap.name || '-'}</td>
          <td><code>${ap.ip || '-'}</code></td>
          <td>
            ${badge(ap.status)}
            <span class="ms-1 text-muted cursor-help" data-bs-toggle="tooltip"
                  data-bs-placement="top"
                  title="El estado no se edita aquí. Usa la página ‘Cambiar estado (ON/OFF)’">🔒</span>
          </td>
          <td>${ap.date ? formatDate(ap.date) : '-'}</td>
          <td>
            <div class="btn-group btn-group-sm">
              <button class="btn btn-outline-primary" data-action="edit">Editar</button>
              <button class="btn btn-outline-danger" data-action="delete">Eliminar</button>
            </div>
          </td>
        </tr>
      `).join('');
      initTooltips();
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-danger">Error: ${e.message}</td></tr>`;
      initTooltips();
    }
  }

  function setCreateModeUI() {
    apStatusSel.value = 'OFF';
    apStatusSel.setAttribute('disabled', 'disabled');
    if (statusHelp) {
      statusHelp.innerHTML = `El estado se cambia en <a href="status.html">“Cambiar estado (ON/OFF)”</a>. Por seguridad, los AP nuevos se crean en <strong>OFF</strong>.`;
    }
    initTooltips();
  }

  function setEditModeUI(currentStatus) {
    apStatusSel.setAttribute('disabled', 'disabled');
    apStatusSel.value = normalizeStatus(currentStatus || 'OFF');
    if (statusHelp) {
      statusHelp.innerHTML = `El estado no se edita aquí. Usa <a href="status.html">“Cambiar estado (ON/OFF)”</a>.`;
    }
    initTooltips();
  }

  function resetForm() {
    editingAp = null;
    dqs('#apForm').reset();
    dqs('#apId').value = '';
    dqs('#saveBtn').textContent = 'Guardar';
    dqs('#cancelEditBtn').classList.add('d-none');
    setCreateModeUI();
  }

  // ---------- Navbar: “Monitoreo” reconoce el “visto”
  const monitorBtn = dqs('#monitorBtn');
  if (monitorBtn) {
    monitorBtn.addEventListener('click', () => {
      setAckNow();           // marcar "atendido" en el momento del click
      // refrescar el estado visual de inmediato
      setTimeout(updateMonitorIndicator, 50);
    });
  }

  // --------- Eventos tabla
  dqs('#refreshBtn').addEventListener('click', async () => {
    await renderTable();
    updateMonitorIndicator();
  });

  dqs('#apTbody').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button[data-action]');
    if (!btn) return;
    const tr = ev.target.closest('tr[data-id]');
    const id = tr?.dataset?.id;
    if (!id) return;

    if (btn.dataset.action === 'edit') {
      try {
        const ap = await fetchOne(id);
        editingAp = ap;
        dqs('#apId').value = ap.id;
        dqs('#apName').value = ap.name || '';
        dqs('#apIp').value = ap.ip || '';
        dqs('#saveBtn').textContent = 'Actualizar';
        dqs('#cancelEditBtn').classList.remove('d-none');
        setEditModeUI(ap.status);
        dqs('#apName').focus();
      } catch {
        showAlert('No se pudo cargar el AP para edición', 'danger');
      }
    }

    if (btn.dataset.action === 'delete') {
      const ok = confirm('¿Eliminar este AP? Esta acción no se puede deshacer.');
      if (!ok) return;
      try {
        await deleteAP(id);
        showAlert('AP eliminado correctamente');
        await renderTable();
        updateMonitorIndicator();
        if (editingAp?.id === id) resetForm();
      } catch {
        showAlert('No se pudo eliminar', 'danger');
      }
    }
  });

  dqs('#cancelEditBtn').addEventListener('click', resetForm);

  // UX: limpiar estado inválido al escribir
  dqs('#apIp').addEventListener('input', () => dqs('#apIp').classList.remove('is-invalid'));
  dqs('#apName').addEventListener('input', () => dqs('#apName').classList.remove('is-invalid'));

  // --------- Submit (crear / actualizar) con validación de IP y NOMBRE únicos
  dqs('#apForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const nameRaw = dqs('#apName').value || '';
    const ip = (dqs('#apIp').value || '').trim();
    const id = dqs('#apId').value;

    let valid = true;
    if (!nameRaw.trim()) { dqs('#apName').classList.add('is-invalid'); valid = false; } else { dqs('#apName').classList.remove('is-invalid'); }
    if (!isValidIPv4(ip)) { dqs('#apIp').classList.add('is-invalid'); valid = false; } else { dqs('#apIp').classList.remove('is-invalid'); }
    if (!valid) return;

    const name = ensurePrefix(nameRaw);
    const nameKey = name.trim().toLowerCase();
    const nowIso = new Date().toISOString();

    try {
      const list = await fetchAPs();

      const duplicateIp = list.some(ap => ap.ip === ip && (id ? ap.id !== id : true));
      if (duplicateIp) {
        dqs('#apIp').classList.add('is-invalid');
        showAlert('Ya existe un dispositivo con esa IP. Cambia por una disponible.', 'danger', 4000);
        dqs('#apIp').focus();
        return;
      }

      const duplicateName = list.some(ap =>
        ((ap.name || '').trim().toLowerCase() === nameKey) && (id ? ap.id !== id : true)
      );
      if (duplicateName) {
        dqs('#apName').classList.add('is-invalid');
        showAlert('Ya existe un “AP Wi-Fi” con ese nombre. Cambia el nombre por uno disponible.', 'danger', 4200);
        dqs('#apName').focus();
        return;
      }

      if (id) {
        const latest = await fetchOne(id);
        const persistedStatus = normalizeStatus(latest?.status);
        const history = Array.isArray(latest?.statusHistory) ? latest.statusHistory : [];

        await updateAP(id, {
          name,
          ip,
          status: persistedStatus,
          date: nowIso,
          statusHistory: history
        });
        showAlert('AP actualizado (nombre/IP) correctamente');
      } else {
        const defaultStatus = 'OFF';
        await createAP({
          name,
          ip,
          status: defaultStatus,
          date: nowIso,
          statusHistory: [{ status: defaultStatus, date: nowIso }]
        });
        showAlert('AP creado en OFF por seguridad');
      }

      resetForm();
      await renderTable();
      updateMonitorIndicator();
    } catch {
      showAlert('Ocurrió un error al guardar', 'danger');
    }
  });

  // Init
  setCreateModeUI();
  renderTable();
  initTooltips();

  // Indicador del botón Monitoreo
  updateMonitorIndicator();
  startMonitorPolling();

  // Refrescar indicador al volver al tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') updateMonitorIndicator();
  });
})();
