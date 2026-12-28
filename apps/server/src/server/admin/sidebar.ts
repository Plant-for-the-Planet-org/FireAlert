/**
 * Remembers if the admin sidebar is hidden. A cookie, so the server renders the
 * right layout at once. No imports here: the browser uses this file too.
 */
export const SIDEBAR_COOKIE = 'fa_admin_sidebar';

// The path is "/", because Next.js loads page data from /_next/data.
export const sidebarCookie = (hidden: boolean): string =>
  `${SIDEBAR_COOKIE}=${
    hidden ? 'hidden' : 'shown'
  }; path=/; max-age=31536000; samesite=lax`;
