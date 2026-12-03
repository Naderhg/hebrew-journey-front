const isBrowserOnHttps =
  typeof window !== "undefined" && window.location.protocol === "https:";

const API_URL = isBrowserOnHttps
  ? ""
  : (import.meta.env["VITE_API_URL"] ?? "http://162.35.184.86");
const STORAGE_SERVER_URL = isBrowserOnHttps
  ? "/storage"
  : (import.meta.env["VITE_STORAGE_SERVER_URL"] ?? "http://209.159.159.106");
const VPS_SERVER_URL = import.meta.env["VITE_VPS_SERVER_URL"] ?? "http://162.35.184.86";

export const SERVER_CONFIG = {
  apiBaseUrl: API_URL,
  storageServerIp: "209.159.159.106",
  storageServerUrl: STORAGE_SERVER_URL,
  vpsServerIp: "162.35.184.86",
  vpsServerUrl: VPS_SERVER_URL,
} as const;

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) {
    localStorage.setItem("עברית שוטפת_access_token", token);
  } else {
    localStorage.removeItem("עברית שוטפת_access_token");
  }
}

export function getAccessToken(): string | null {
  if (!accessToken) {
    accessToken = localStorage.getItem("עברית שוטפת_access_token");
  }
  return accessToken;
}

// The API runs on a separate origin (IP), so SameSite=Lax cookies never reach
// /api/auth/refresh. We persist the refresh token and send it in the body.
export function setRefreshToken(token: string | null) {
  if (token) {
    localStorage.setItem("עברית שוטפת_refresh_token", token);
  } else {
    localStorage.removeItem("עברית שוטפת_refresh_token");
  }
}

export function getRefreshToken(): string | null {
  return localStorage.getItem("עברית שוטפת_refresh_token");
}

type FetchOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
};

async function refreshAccessToken(): Promise<boolean> {
  const rt = getRefreshToken();
  if (!rt) return false;
  try {
    const res = await fetch(`${API_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    setAccessToken(data.accessToken);
    if (data.refreshToken) setRefreshToken(data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

export async function apiFetch<T = unknown>(path: string, options: FetchOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (!options.skipAuth) {
    const token = getAccessToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  let res = await fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : null,
    credentials: "include",
  });

  if (res.status === 401 && !options.skipAuth) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      headers["Authorization"] = `Bearer ${getAccessToken()}`;
      res = await fetch(`${API_URL}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body ? JSON.stringify(options.body) : null,
        credentials: "include",
      });
    }
  }

  if (!res.ok) {
    let error: { error?: string; message?: string; code?: string };
    try {
      error = await res.json();
    } catch {
      error = { error: `HTTP ${res.status}` };
    }
    const err = new Error(error.error ?? error.message ?? `HTTP ${res.status}`) as Error & {
      code?: string | undefined;
      status?: number;
    };
    err.code = error.code;
    err.status = res.status;
    throw err;
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export { API_URL };

const STORAGE_HOST_PREFIX = "http://209.159.159.106";
const API_IP_PREFIX = "http://162.35.184.86";
const API_IP_SECURE_HOST = "https://api.162.35.184.86.sslip.io";

export function mediaSrc(url: string): string {
  if (!url) return url;
  if (isBrowserOnHttps && url.startsWith(STORAGE_HOST_PREFIX)) {
    // Strip an optional port (":9000") — storage nginx serves the same files
    // on port 80, which is what the /storage proxy targets. Without this the
    // port leaks into the path ("/storage:9000/...") and breaks playback.
    const rest = url.slice(STORAGE_HOST_PREFIX.length).replace(/^:\d+(?=\/)/, "");
    return `/storage${rest}`;
  }
  // Files stored on the API VPS itself (local-disk fallback) must load over
  // HTTPS — the raw http://IP URL gets blocked as mixed content.
  if (isBrowserOnHttps && url.startsWith(API_IP_PREFIX)) {
    return `${API_IP_SECURE_HOST}${url.slice(API_IP_PREFIX.length)}`;
  }
  return url;
}

export async function uploadFile(
  file: Blob,
  uploadType: "audio" | "courses" | "avatars" | "reports" | "videos" | "payments" | "chat" | "workspace" | "community",
): Promise<{ url: string; filename: string; size: number }> {
  const doUpload = () =>
    fetch(`${API_URL}/api/storage/upload?type=${uploadType}`, {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        Authorization: `Bearer ${getAccessToken()}`,
      },
      body: file,
      credentials: "include",
    });

  let res = await doUpload();
  if (res.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) res = await doUpload();
  }

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      message = err.error ?? err.message ?? message;
    } catch {
      // keep default
    }
    throw new Error(message);
  }
  return res.json();
}
