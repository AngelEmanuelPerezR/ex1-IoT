(function () {
  const { dqs, showAlert, normalizeStatus, badge, formatDate } = window.Utils;
  const { fetchAPs } = window.API;
  const { MEX_TZ } = window.APP_CONFIG;

  const LIMIT = 15;
  const REFRESH_MS = 2000; // 2 segundos fijos
  const ACK_KEY = 'monitorAckTs';
  let autoTimer = null;
  let chart = null;

  // Al entrar al monitor, marca todo “visto”
  function setAckNow() {
    localStorage.setItem(ACK_KEY, String(Date.now()));
  }
  setAckNow();

  // ===== Helpers =====
  function parseDateSafe(iso) {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }
  function relTime(date) {
    try {
      const rtf = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' });
      const now = new Date();
      const diffMs = date.getTime() - now.getTime();
      const diffSec = Math.round(diffMs / 1000);
      const absSec = Math.abs(diffSec);
      if (absSec < 60) return rtf.format(Math.sign(diffSec) * Math.round(diffSec), 'second');
      const diffMin = Math.round(diffSec / 60);
      if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
      const diffHr = Math.round(diffMin / 60);
      if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
      const diffDay = Math.round(diffHr / 24);
      return rtf.format(diffDay, 'day');
    } catch {
      return '';
    }
  }
  function formatFull(date) {
    try {
      return new Intl.DateTimeFormat('es-MX', {
        timeZone: MEX_TZ, dateStyle: 'short', timeStyle: 'medium'
      }).format(date);
    } catch { return date.toISOString(); }
  }

  function countByStatus(events) {
    let on = 0, off = 0;
    for (const e of events) {
      const s = normalizeStatus(e.status);
      if (s === 'ON') on++; else if (s === 'OFF') off++;
    }
    return { on, off };
  }

  function buildHourlyBuckets(events) {
    const now = new Date();
    const labels = [];
    const counts = new Array(24).fill(0);

    for (let i = 23; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 60 * 60 * 1000);
      const label = d.toLocaleTimeString('es-MX', { timeZone: MEX_TZ, hour: '2-digit', minute: '2-digit' });
      labels.push(label);
    }
    for (const e of events) {
      const d = parseDateSafe(e.date);
      if (!d) continue;
      const diffH = (now - d) / (1000 * 60 * 60);
      if (diffH >= 0 && diffH < 24) {
        const bucketIndex = 23 - Math.floor(diffH);
        counts[bucketIndex] += 1;
      }
    }
    return { labels, counts };
  }

  function renderTable(events) {
    const tbody = dqs('#eventsTbody');
    if (!events.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-body-secondary">No hay eventos suficientes (aún).</td></tr>`;
      dqs('#eventsNote').textContent = 'Tip: genera cambios ON/OFF en la página "Cambiar estado (ON/OFF)" para poblar el historial.';
      return;
    }
    tbody.innerHTML = events.map(ev => {
      const d = parseDateSafe(ev.date);
      const when = d ? `${formatFull(d)} · ${relTime(d)}` : '-';
      const s = normalizeStatus(ev.status);
      const badgeCls = s === 'ON' ? 'success' : 'secondary';
      return `
        <tr>
          <td>${when}</td>
          <td><span class="badge text-bg-${badgeCls}">${s}</span></td>
          <td>${ev.name || '-'}</td>
          <td><code>${ev.ip || '-'}</code></td>
        </tr>
      `;
    }).join('');
    const note = `Mostrando ${events.length} evento(s) de un máximo de ${LIMIT}.`;
    dqs('#eventsNote').textContent = note;
  }

  function renderChart(events) {
    const ctx = document.getElementById('eventsChart');
    if (!ctx) return;
    const { labels, counts } = buildHourlyBuckets(events);

    const dataset = { label: 'Eventos', data: counts, borderWidth: 1 };

    if (!chart) {
      chart = new Chart(ctx, {
        type: 'bar',
        data: { labels, datasets: [dataset] },
        options: {
          responsive: true,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, precision: 0 } }
        }
      });
    } else {
      chart.data.labels = labels;
      chart.data.datasets[0].data = counts;
      chart.update();
    }
  }

  async function loadAll() {
    try {
      const list = await fetchAPs();
      const pool = [];
      for (const ap of list) {
        if (Array.isArray(ap.statusHistory)) {
          for (const item of ap.statusHistory) {
            pool.push({ id: ap.id, name: ap.name, ip: ap.ip, status: item.status, date: item.date });
          }
        }
      }
      const sorted = pool
        .filter(ev => !!parseDateSafe(ev.date))
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, LIMIT);

      dqs('#cardDevices').textContent = list.length;
      dqs('#cardEvents').textContent = sorted.length;
      const { on, off } = countByStatus(sorted);
      dqs('#cardOn').textContent = on;
      dqs('#cardOff').textContent = off;

      dqs('#lastUpdated').textContent = formatDate(new Date().toISOString());

      renderTable(sorted);
      renderChart(sorted);
      // Cada carga representa que lo estás mirando: marcar como visto
      setAckNow();
    } catch (e) {
      showAlert('No se pudo cargar el monitoreo', 'danger');
    }
  }

  function clearAuto() {
  if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
}
function setupAuto() {
  clearAuto();
  const enabled = dqs('#autoRefreshSwitch').checked;
  if (enabled) {
    autoTimer = setInterval(loadAll, REFRESH_MS);
  }
}


  dqs('#refreshBtn').addEventListener('click', loadAll);
  dqs('#autoRefreshSwitch').addEventListener('change', setupAuto);
  //dqs('#intervalSelect').addEventListener('change', setupAuto);

  // Init
  loadAll();
})();
