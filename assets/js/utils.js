(function () {
  const { MEX_TZ } = window.APP_CONFIG;

  function dqs(sel) { return document.querySelector(sel); }

  function showAlert(message, type = 'success', timeout = 2400) {
    const box = dqs('#alertBox');
    if (!box) return;
    box.className = `alert alert-${type}`;
    box.textContent = message;
    box.classList.remove('d-none');
    if (timeout) setTimeout(() => box.classList.add('d-none'), timeout);
  }

  function isValidIPv4(ip) {
    const re = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
    return re.test(String(ip).trim());
  }

  function ensurePrefix(name) {
    const base = 'AP Wi-Fi ';
    const raw = String(name || '').trim();
    if (!raw.toLowerCase().startsWith('ap wi-fi ')) {
      return base + raw;
    }
    // Normaliza capitalización
    return raw.replace(/^ap wi-?fi/i, 'AP Wi-Fi ');
  }

  function normalizeStatus(s) {
    if (!s) return 'OFF';
    const t = String(s).toUpperCase();
    if (t === 'ENCENDIDO') return 'ON';
    if (t === 'APAGADO') return 'OFF';
    return (t === 'ON' || t === 'OFF') ? t : 'OFF';
  }

  function badge(status) {
    const s = normalizeStatus(status);
    const cls = s === 'ON' ? 'success' : (s === 'OFF' ? 'secondary' : 'warning');
    return `<span class="badge bg-${cls} badge-status">${s}</span>`;
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso);
      return new Intl.DateTimeFormat('es-MX', {
        timeZone: MEX_TZ, dateStyle: 'short', timeStyle: 'medium'
      }).format(d);
    } catch { return iso || '—'; }
  }

  window.Utils = {
    dqs,
    showAlert,
    isValidIPv4,
    ensurePrefix,
    normalizeStatus,
    badge,
    formatDate
  };
})();
