export const API_URL = import.meta.env.VITE_API_URL ?? "";

export const ENDPOINTS = {
  register: "/api/Auth/register",
  login: "/api/Auth/login",
  users: "/api/users"
};

export function registerBody(data) {
  return {
    lastName: data.lastName,
    firstName: data.firstName,
    email: data.email,
    phone: data.phone,
    password: data.password
  };
}

export function loginBody(data) {
  return {
    email: data.email,
    password: data.password
  };
}

export function getUserId(data, token) {
  const source = data?.user || data?.profile || data || {};
  const directId = source.id || source.Id || source.userId || source.UserId ||
    source.userID || source.sub || source.subject || "";
  if (directId) return String(directId);

  if (!token) return "";
  try {
    const payloadPart = token.split(".")[1];
    if (!payloadPart) return "";
    const base64 = payloadPart.replace(/-/g, "+").replace(/_/g, "/")
      .padEnd(Math.ceil(payloadPart.length / 4) * 4, "=");
    const payload = JSON.parse(atob(base64));
    return String(
      payload.nameid || payload.nameIdentifier || payload.sub ||
      payload["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"] ||
      payload["http://schemas.microsoft.com/identity/claims/objectidentifier"] ||
      payload.userId || payload.UserId || payload.id || payload.Id || ""
    );
  } catch {
    return "";
  }
}

export function parseLogin(data, credentials) {
  const source = data.user || data.profile || data;
  const token = data.token;
  return {
    token,
    user: {
      id: getUserId(data, token),
      firstName: source.firstName || source.FirstName || "",
      lastName: source.lastName || source.LastName || "",
      email: source.email || source.Email || credentials.email,
      phone: source.phone || source.Phone || "",
      role: source.role || source.Role || "",
      discountCategory: source.discountCategory || source.DiscountCategory || "none"
    }
  };
}

export function parseError(data) {
  if (!data) return "";
  return data.message || data.error || "";
}
