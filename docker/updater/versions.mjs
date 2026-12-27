const VERSION = /^\d+\.\d+\.\d+$/;

export const isVersion = (value) => typeof value === "string" && VERSION.test(value);

export function isNewer(candidate, current) {
  if (!isVersion(candidate) || !isVersion(current)) return false;
  const [a, b] = [candidate, current].map((version) => version.split(".").map(Number));
  const difference = a.map((part, index) => part - b[index]).find((part) => part !== 0);
  return (difference ?? 0) > 0;
}
