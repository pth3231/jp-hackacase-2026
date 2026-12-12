export function resolveApiUrl(
  configuredUrl: string | undefined,
  metroHost: string | undefined,
  isWeb: boolean,
): string {
  if (configuredUrl !== undefined) return configuredUrl;
  if (metroHost) return `http://${metroHost}:8000`;
  return isWeb ? "http://localhost:8000" : "http://10.0.2.2:8000";
}
