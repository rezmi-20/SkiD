const FOCUS_MODE_ROUTE_PATTERNS: readonly RegExp[] = [
  /^\/(?:client|worker)\/messages\/[a-zA-Z0-9_-]+(?:\/|$)/,
  /^\/(?:client|worker)\/pay(?:\/|$)/,
  /^\/(?:client|worker)\/jobs\/new(?:\/|$)/,
  /^\/(?:client|worker)\/contract-setup(?:\/|$)/,
  /^\/(?:client|worker)\/contract\/new(?:\/|$)/,
  /^\/(?:client|worker)\/contracts\/[^/]+(?:\/|$)/,
  /^\/contracts\/[^/]+(?:\/|$)/,
  /^\/(?:client|worker)\/disputes\/new(?:\/|$)/,
  /^\/(?:client|worker)\/rate(?:\/|$)/,
  /^\/checkout(?:\/|$)/,
];

export function isFocusModeRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return FOCUS_MODE_ROUTE_PATTERNS.some((pattern) => pattern.test(pathname));
}

export function getTabRoots(role: "client" | "worker"): readonly string[] {
  return role === "worker"
    ? [
        "/worker/dashboard",
        "/worker/community",
        "/worker/gigs",
        "/worker/messages",
        "/worker/profile",
      ]
    : [
        "/client/dashboard",
        "/client/community",
        "/client/search",
        "/client/messages",
        "/client/profile",
      ];
}

export function isTabRootRoute(
  pathname: string | null | undefined,
  role: "client" | "worker",
): boolean {
  if (!pathname) return false;
  return getTabRoots(role).includes(pathname);
}
