const API = {
  save(j) { sessionStorage.setItem('at', j.access_token); sessionStorage.setItem('rt', j.refresh_token); },
  clear() { sessionStorage.removeItem('at'); sessionStorage.removeItem('rt'); },
  async req(method, url, body, retry = true) {
    const h = { 'Content-Type': 'application/json' }, t = sessionStorage.getItem('at');
    if (t) h.Authorization = 'Bearer ' + t;
    const r = await fetch(url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (e) { /* sin cuerpo */ }
    if (r.status === 401 && retry && !url.includes('/auth/') && sessionStorage.getItem('rt')) {
      if (await API.refresh()) return API.req(method, url, body, false);
    }
    if (!r.ok) { const e = new Error((j && j.error) || ('Error ' + r.status)); e.status = r.status; e.data = j; throw e; }
    return j;
  },
  get: u => API.req('GET', u),
  post: (u, b) => API.req('POST', u, b || {}),
  put: (u, b) => API.req('PUT', u, b || {}),
  async login(email, password) { const j = await API.req('POST', '/api/auth/login', { email, password }); API.save(j); return j.perfil; },
  async refresh() {
    try { const j = await API.req('POST', '/api/auth/refresh', { refresh_token: sessionStorage.getItem('rt') }, false); API.save(j); return true; }
    catch (e) { API.clear(); return false; }
  }
};
