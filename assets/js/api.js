(function () {
  const { API_BASE } = window.APP_CONFIG;

  async function fetchAPs() {
    const res = await fetch(API_BASE);
    if (!res.ok) throw new Error('No se pudo obtener el listado');
    const data = await res.json();
    data.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return data;
  }

  async function fetchOne(id) {
    const res = await fetch(`${API_BASE}/${id}`);
    if (!res.ok) throw new Error('No se pudo obtener el AP');
    return res.json();
  }

  async function createAP(ap) {
    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ap)
    });
    if (!res.ok) throw new Error('No se pudo crear el AP');
    return res.json();
  }

  async function updateAP(id, patchObj) {
    // Usamos PUT para mantener compatibilidad en MockAPI
    const res = await fetch(`${API_BASE}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patchObj)
    });
    if (!res.ok) throw new Error('No se pudo actualizar el AP');
    return res.json();
  }

  async function deleteAP(id) {
    const res = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('No se pudo eliminar el AP');
    return res.json();
  }

  window.API = { fetchAPs, fetchOne, createAP, updateAP, deleteAP };
})();
