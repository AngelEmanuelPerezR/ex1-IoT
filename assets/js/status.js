(async function () {
  const { dqs, showAlert, normalizeStatus, badge, formatDate } = window.Utils;
  const { fetchAPs, fetchOne, updateAP } = window.API;
  const { POLL_MS } = window.APP_CONFIG;

  // SVG para ON (ondas animadas)
  const WIFI_ON_SVG = `
<svg class="wifi-on" viewBox="0 0 96 96" width="96" height="96" role="img" aria-label="WiFi encendido">
  <g fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <path class="arc arc-3" d="M16 40c8-8 20-16 32-16s24 8 32 16" />
    <path class="arc arc-2" d="M24 52c6-6 14-12 24-12s18 6 24 12" />
    <path class="arc arc-1" d="M36 64c4-4 8-6 12-6s8 2 12 6" />
    <circle class="dot" cx="48" cy="76" r="4" />
  </g>
</svg>`;

  // SVG para OFF (wifi con círculo y línea diagonal)
  const WIFI_OFF_SVG = `
<svg class="wifi-off" viewBox="0 0 96 96" width="96" height="96" role="img" aria-label="WiFi apagado">
  <g fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <path class="arc" d="M16 40c8-8 20-16 32-16s24 8 32 16" />
    <path class="arc" d="M24 52c6-6 14-12 24-12s18 6 24 12" />
    <path class="arc" d="M36 64c4-4 8-6 12-6s8 2 12 6" />
    <circle class="dot" cx="48" cy="76" r="4" />
    <circle class="circle" cx="48" cy="48" r="30" />
    <line class="slash" x1="28" y1="68" x2="68" y2="28" />
  </g>
</svg>`;

  let currentId = null;
  let pollHandle = null;

  async function loadSelect() {
    const sel = dqs('#apSelect');
    sel.innerHTML = `<option value="">Cargando…</option>`;
    try {
      const list = await fetchAPs();
      sel.innerHTML = `<option value="">— Selecciona —</option>` +
        list.map(ap => `<option value="${ap.id}">${ap.name || '(sin nombre)'} · ${ap.ip || '-'}</option>`).join('');
    } catch {
      sel.innerHTML = `<option value="">Error al cargar</option>`;
    }
  }

  function renderHistory(histArr) {
    const body = dqs('#historyBody');
    if (!Array.isArray(histArr) || !histArr.length) {
      body.innerHTML = `<tr><td colspan="3" class="text-center py-4 text-body-secondary">Sin historial</td></tr>`;
      return;
    }
    body.innerHTML = histArr.slice(0, 5).map((item, idx) => `
      <tr>
        <td class="text-body-secondary">${idx + 1}</td>
        <td>${badge(item.status)}</td>
        <td>${item.date ? formatDate(item.date) : '-'}</td>
      </tr>
    `).join('');
  }

  // FUNCIÓN QUE AYUDA A DIBUJAR EL ICONO WIFI
  function updateWifiIcon(status) {
    const host = dqs('#wifiStatusIcon');
    if (!host) return;
    const s = normalizeStatus(status);
    if (s === 'ON') {
      host.innerHTML = WIFI_ON_SVG;
    } else {
      host.innerHTML = WIFI_OFF_SVG;
    }
  }

  async function renderCurrent() {
    if (!currentId) return;
    try {
      const ap = await fetchOne(currentId);
      dqs('#currentStatus').innerHTML = badge(ap.status);
      updateWifiIcon(ap.status); // <-- icono ON/OFF
      dqs('#currentDate').textContent = ap.date ? formatDate(ap.date) : '—';
      dqs('#currentIp').textContent = ap.ip || '—';
      renderHistory(ap.statusHistory);
    } catch {
      showAlert('No se pudo actualizar la información', 'danger');
    }
  }

  async function changeState(newStatus) {
    if (!currentId) return;
    try {
      const ap = await fetchOne(currentId);
      const now = new Date().toISOString();
      const history = Array.isArray(ap.statusHistory) ? ap.statusHistory : [];
      const entry = { status: normalizeStatus(newStatus), date: now };
      const newHistory = [entry, ...history].slice(0, 10);

      await updateAP(currentId, {
        name: ap.name,
        ip: ap.ip,
        status: entry.status,
        date: now,
        statusHistory: newHistory
      });

      showAlert(`Estado actualizado a ${entry.status}`);
      dqs('#currentStatus').innerHTML = badge(entry.status);
      dqs('#currentDate').textContent = formatDate(now);
      renderHistory(newHistory);
      updateWifiIcon(entry.status); // <-- actualizar icono
    } catch {
      showAlert('No se pudo cambiar el estado', 'danger');
    }
  }

  // Eventos
  dqs('#apSelect').addEventListener('change', async (e) => {
    currentId = e.target.value || null;
    if (!currentId) {
      dqs('#historyBody').innerHTML = `<tr><td colspan="3" class="text-center py-4 text-body-secondary">Selecciona un AP…</td></tr>`;
      dqs('#currentStatus').textContent = '—';
      dqs('#currentDate').textContent = '—';
      dqs('#currentIp').textContent = '—';
      const iconHost = dqs('#wifiStatusIcon');
      if (iconHost) iconHost.innerHTML = '';
      if (pollHandle) { clearInterval(pollHandle); pollHandle = null; }
      return;
    }
    await renderCurrent();
    if (pollHandle) clearInterval(pollHandle);
    pollHandle = setInterval(renderCurrent, POLL_MS);
  });

  dqs('#btnOn').addEventListener('click', () => changeState('ON'));
  dqs('#btnOff').addEventListener('click', () => changeState('OFF'));
  dqs('#refreshBtn').addEventListener('click', renderCurrent);

  // Init
  loadSelect();
})();
