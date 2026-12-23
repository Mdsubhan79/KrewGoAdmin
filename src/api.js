const BASE = import.meta.env.VITE_API_URL || "/api";
// sessionStorage: the login ends when the tab is closed (safer for an admin panel)
export const getToken = () => sessionStorage.getItem("kg_admin_token");
export const setToken = (t) => (t ? sessionStorage.setItem("kg_admin_token", t) : sessionStorage.removeItem("kg_admin_token"));

export async function api(path, { method = "GET", body, form } = {}) {
  const headers = {};
  if (getToken()) headers.Authorization = "Bearer " + getToken();
  if (body) headers["Content-Type"] = "application/json";
  let res;
  try { res = await fetch(BASE + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) }); }
  catch { throw new Error("Cannot reach the server. Make sure the backend is running (npm run dev in the server folder)."); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/auth/admin-login") { setToken(null); window.dispatchEvent(new Event("kg-logout")); }
  if (!res.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}
