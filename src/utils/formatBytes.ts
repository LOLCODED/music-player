const UNITS = ["B", "KB", "MB", "GB", "TB"];

// "850 KB", "12.3 MB", "1.24 GB": decimal units, as iOS shows storage.
export function formatBytes(bytes: number): string {
  if (!isFinite(bytes) || bytes <= 0) return "0 MB";
  const exponent = Math.min(Math.floor(Math.log10(bytes) / 3), UNITS.length - 1);
  const value = bytes / 1000 ** exponent;
  const digits = value >= 100 || exponent < 2 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${UNITS[exponent]}`;
}
