const API_BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    if (body?.detail) {
      message = Array.isArray(body.detail)
        ? body.detail.map((item) => item.msg || JSON.stringify(item)).join("; ")
        : body.detail;
    }
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return body;
}

export const api = {
  health: () => request("/api/health"),
  getData: () => request("/api/data"),
  getResults: () => request("/api/results"),
  optimize: (payload) =>
    request("/api/optimize", { method: "POST", body: JSON.stringify(payload) }),
  createOrder: (payload) =>
    request("/api/orders", { method: "POST", body: JSON.stringify(payload) }),
  updateOrder: (id, payload) =>
    request(`/api/orders/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteOrder: (id) => request(`/api/orders/${id}`, { method: "DELETE" }),
  updateWorker: (id, payload) =>
    request(`/api/workers/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  updateMachine: (id, payload) =>
    request(`/api/machines/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  updateResource: (id, payload) =>
    request(`/api/resources/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  updateWeights: (payload) =>
    request("/api/weights", { method: "PUT", body: JSON.stringify(payload) }),
  reset: () => request("/api/reset", { method: "POST" }),
};
