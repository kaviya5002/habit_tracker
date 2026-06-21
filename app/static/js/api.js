/* api.js — Centralized fetch wrapper with auth token injection */

const API_BASE = "/api";

const Api = (() => {
  const getToken = () => localStorage.getItem("token");

  async function request(method, path, body = null) {
    const headers = { "Content-Type": "application/json" };
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const opts = { method, headers, credentials: "include" };
    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(`${API_BASE}${path}`, opts);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) throw { status: res.status, message: data.error || "Request failed", fields: data.fields };
    return data;
  }

  return {
    get:    (path)         => request("GET",    path),
    post:   (path, body)   => request("POST",   path, body),
    put:    (path, body)   => request("PUT",    path, body),
    delete: (path)         => request("DELETE", path),
  };
})();
