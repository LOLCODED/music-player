const TABLET_SHORT_SIDE = 700;

export function deviceName(isNative: boolean): string {
  if (!isNative) return "This browser";
  return Math.min(window.screen.width, window.screen.height) >= TABLET_SHORT_SIDE ? "This iPad" : "This iPhone";
}
