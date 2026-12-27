export const APP_VERSION = __APP_VERSION__;

const VERSION = /^\d+\.\d+\.\d+$/;

export const isVersion = (value: unknown): value is string => typeof value === "string" && VERSION.test(value);

export function isNewer(candidate: string | null | undefined, current: string): boolean {
  if (!isVersion(candidate) || !isVersion(current)) return false;
  const [a, b] = [candidate, current].map((version) => version.split(".").map(Number));
  return (a.map((part, index) => part - b[index]).find((difference) => difference !== 0) ?? 0) > 0;
}
