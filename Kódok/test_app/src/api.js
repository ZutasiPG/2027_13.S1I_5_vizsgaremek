import {
  API_URL,
  ENDPOINTS,
  loginBody,
  parseError,
  parseLogin,
  registerBody
} from "./config.js";

function extractMessage(data, text) {
  if (data && typeof data === "object") {
    const direct = parseError(data);
    if (direct) return String(direct);
    if (data.errors && typeof data.errors === "object") {
      const first = Object.values(data.errors).flat()[0];
      if (first) return String(first);
    }
    if (data.detail) return String(data.detail);
    if (data.title) return String(data.title);
  }
  if (typeof data === "string" && data.trim()) return data.trim();
  if (text && text.trim() && text.length < 200) return text.trim();
  return "";
}

async function post(path, body) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error("A szerver nem érhető el. Próbálja újra később.");
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = extractMessage(data, text);
    throw new Error(message || `Valami hiba történt (${response.status}). Próbálja újra.`);
  }

  if (data === null && text.trim()) return text.trim();
  return data || {};
}

async function request(path, options) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch {
    throw new Error("A szerver nem érhető el. Próbálja újra később.");
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message = extractMessage(data, text);
    throw new Error(message || `Valami hiba történt (${response.status}). Próbálja újra.`);
  }
  if (data === null && text.trim()) return text.trim();
  return data || {};
}

export function register(payload) {
  return post(ENDPOINTS.register, registerBody(payload));
}

export async function login(credentials) {
  const data = await post(ENDPOINTS.login, loginBody(credentials));
  const source = typeof data === "string" ? { token: data } : data;
  const token = source.token || source.accessToken || source.access_token || source.jwt || source.Token;
  return parseLogin({ ...source, token, user: source.user || source }, credentials);
}

export function getUser(token, userId) {
  return request(`${ENDPOINTS.users}/${encodeURIComponent(userId)}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`
    }
  });
}

export function updateProfile(token, userId, payload) {
  return request(`${ENDPOINTS.users}/${encodeURIComponent(userId)}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });
}

export function apiRequest(endpoint, method = "GET", body = null) {
  let token = "";
  try {
    const session = JSON.parse(localStorage.getItem("belepes.session") || "null");
    token = session?.token || "";
  } catch {
    token = "";
  }

  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const options = { method, headers };
  if (body != null) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  return request(endpoint.startsWith("/") ? endpoint : `/${endpoint}`, options);
}