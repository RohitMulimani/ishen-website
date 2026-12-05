// Fetch wrapper. Login uses httpOnly cookies set by the server, so no tokens are ever visible to JavaScript.
const api = {
  async request(method, url, body, base = '/api') {
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (body instanceof FormData) opts.body = body;
    else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let res;
    try { res = await fetch(base + url, opts); } catch (e) { throw new Error('Cannot reach the server. Check your connection.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const err = new Error(data.message || 'Something went wrong'); err.status = res.status; throw err; }
    return data;
  },
  get: (u) => api.request('GET', u),
  post: (u, b) => api.request('POST', u, b),
  put: (u, b) => api.request('PUT', u, b),
  patch: (u, b) => api.request('PATCH', u, b),
  del: (u) => api.request('DELETE', u),
};
