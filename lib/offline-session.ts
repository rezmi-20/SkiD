export type CachedOfflineRole = "client" | "worker" | null;

const OFFLINE_ROLE_KEY = "direskill_offline_role";

export function getCachedOfflineRole(): CachedOfflineRole {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(OFFLINE_ROLE_KEY);
    return val === "client" || val === "worker" ? val : null;
  } catch {
    return null;
  }
}

export function setCachedOfflineRole(role: "client" | "worker" | null | undefined) {
  if (typeof window === "undefined") return;
  try {
    if (role === "client" || role === "worker") {
      window.localStorage.setItem(OFFLINE_ROLE_KEY, role);
    } else {
      window.localStorage.removeItem(OFFLINE_ROLE_KEY);
    }
  } catch {
    // Ignore storage errors in private browsing modes
  }
}

export async function clearOfflineSessionData() {
  setCachedOfflineRole(null);
  if (typeof window === "undefined") return;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
      const sw = navigator.serviceWorker.controller || reg?.active || reg?.waiting;
      sw?.postMessage({ type: "CLEAR_USER_CACHE" });
    }
    if ("caches" in window) {
      await caches.delete("direskill-session-v1").catch(() => undefined);
    }
  } catch {
    // Non-blocking
  }
}

export function getOfflineHomeDestination(role: CachedOfflineRole): string {
  if (role === "worker") return "/worker/dashboard";
  if (role === "client") return "/client/dashboard";
  return "/login";
}
