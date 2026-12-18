/** Resolve public assets and API endpoints relative to Vite's configured base URL. */
export function assetUrl(path: string): string {
  return import.meta.env.BASE_URL + path.replace(/^\//, '')
}
