/** Sign-in and admin pages: outside the public, translated website (decision 0011). */
export function isAppPath(pathname: string): boolean {
  return /^\/(admin|login)(\/|$)/.test(pathname);
}
