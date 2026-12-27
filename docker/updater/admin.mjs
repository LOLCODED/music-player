const TIMEOUT_MS = 8_000;

export function readCredentials(headers) {
  const username = decodeURIComponent(headers["x-subsonic-user"] ?? "");
  const token = headers["x-subsonic-token"];
  const salt = headers["x-subsonic-salt"];
  return username && token && salt ? { username, token, salt } : null;
}

export async function isAdmin(subsonicUrl, credentials) {
  if (!credentials) return false;
  const { username, token, salt } = credentials;
  const body = new URLSearchParams({ u: username, t: token, s: salt, v: "1.16.1", c: "CascadeUpdater", f: "json", username });
  const response = await fetch(`${subsonicUrl.replace(/\/$/, "")}/rest/getUser.view`, {
    method: "POST",
    body,
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const payload = (await response.json())["subsonic-response"];
  return payload?.status === "ok" && payload.user?.username?.toLowerCase() === username.toLowerCase() && payload.user.adminRole === true;
}
