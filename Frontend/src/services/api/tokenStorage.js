const TOKEN_KEYS = ["auth_token", "token", "hrms_token"];

export function getToken() {
  for (const key of TOKEN_KEYS) {
    const value = sessionStorage.getItem(key) || localStorage.getItem(key);
    if (value) return value;
  }
  return "";
}

export function saveToken(token) {
  if (!token) return;
  sessionStorage.setItem("auth_token", token);
  localStorage.setItem("token", token);
  localStorage.setItem("hrms_token", token);
}

export function clearToken() {
  TOKEN_KEYS.forEach((key) => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  });
}

export function decodeJwtPayload(token) {
  try {
    const base64Url = String(token).split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "===".slice((base64.length + 3) % 4);
    const json = decodeURIComponent(
      atob(padded)
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}
