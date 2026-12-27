export function unavailableLabel(count: number): string {
  return count > 0 ? `${count} unavailable` : "";
}

export function removeSongMessage(title: string, unavailableCount: number): string {
  const question = `Remove "${title}" from this playlist?`;
  if (unavailableCount === 0) return question;
  const entries = unavailableCount === 1 ? "1 unavailable song" : `${unavailableCount} unavailable songs`;
  return `${question} This also clears ${entries} the server is hiding from this playlist.`;
}
