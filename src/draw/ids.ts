export function createIdSequence(prefix: string, existing: readonly { id: string }[]): () => string {
  let last = Math.max(0, ...existing.map((item) => Number(item.id.slice(prefix.length)) || 0));
  return () => `${prefix}${++last}`;
}

export function normalizeLabel(value: string): string {
  return value.normalize("NFC").trim();
}

export const MAX_LABEL_LENGTH = 20;

export function labelLength(value: string): number {
  return [...value].length;
}
