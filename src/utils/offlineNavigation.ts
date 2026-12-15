// Navigation state asking the offline home page to start shuffling everything once it opens.
export const SHUFFLE_ON_OPEN = { shuffleAll: true };

export function wantsShuffleOnOpen(state: unknown): boolean {
  return !!(state as Partial<typeof SHUFFLE_ON_OPEN> | null)?.shuffleAll;
}
