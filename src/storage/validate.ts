import { labelLength, MAX_LABEL_LENGTH } from "../draw/ids";
import { MAX_PRIZE_TOTAL } from "../draw/prizes";
import { MAX_PARTICIPANTS } from "../draw/roster";
import type { DrawRecord, DrawState, Participant, Prize, Slot } from "../draw/types";

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isLabel = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "" && labelLength(value) <= MAX_LABEL_LENGTH;
const isDate = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
const isUnique = (values: unknown[]) => new Set(values).size === values.length;

function isListOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

const isParticipant = (value: unknown): value is Participant =>
  isObject(value) &&
  typeof value.id === "string" &&
  isLabel(value.label) &&
  (value.status === "waiting" || value.status === "won");

const isPrize = (value: unknown): value is Prize =>
  isObject(value) &&
  typeof value.id === "string" &&
  isLabel(value.name) &&
  isCount(value.total) &&
  value.total >= 1 &&
  isCount(value.remaining) &&
  value.remaining <= value.total;

const isSlot = (value: unknown): value is Slot =>
  isObject(value) && (value.kind === "blank" || (value.kind === "prize" && typeof value.prizeId === "string"));

const isRecord = (value: unknown): value is DrawRecord =>
  isObject(value) &&
  isCount(value.round) &&
  typeof value.participantId === "string" &&
  (value.prizeId === null || typeof value.prizeId === "string") &&
  isDate(value.drawnAt) &&
  (value.receivedAt === null || isDate(value.receivedAt));

const isPending = (value: unknown): value is DrawState["pending"] =>
  value === null || (isObject(value) && isCount(value.slotIndex));

function hasShape(value: unknown): value is DrawState {
  return (
    isObject(value) &&
    (value.phase === "setup" || value.phase === "drawing" || value.phase === "finished") &&
    isListOf(value.participants, isParticipant) &&
    isListOf(value.queue, (item): item is string => typeof item === "string") &&
    isListOf(value.prizes, isPrize) &&
    isListOf(value.slots, isSlot) &&
    isPending(value.pending) &&
    isListOf(value.records, isRecord)
  );
}

function withinLimits({ participants, prizes }: DrawState): boolean {
  return (
    participants.length <= MAX_PARTICIPANTS &&
    prizes.reduce((sum, prize) => sum + prize.total, 0) <= MAX_PRIZE_TOTAL &&
    isUnique(participants.map((p) => p.id)) &&
    isUnique(participants.map((p) => p.label)) &&
    isUnique(prizes.map((p) => p.id)) &&
    isUnique(prizes.map((p) => p.name))
  );
}

function recordsMatch({ participants, prizes, records }: DrawState): boolean {
  const known = new Set(participants.map((p) => p.id));
  const wins = records.filter((record) => record.prizeId !== null);
  const winnerIds = new Set(wins.map((record) => record.participantId));
  return (
    records.every((record, index) => record.round === index + 1 && known.has(record.participantId)) &&
    winnerIds.size === wins.length &&
    participants.every((p) => (p.status === "won") === winnerIds.has(p.id)) &&
    wins.every((record) => prizes.some((prize) => prize.id === record.prizeId)) &&
    prizes.every((prize) => prize.total - prize.remaining === wins.filter((r) => r.prizeId === prize.id).length)
  );
}

function boardMatches({ slots, prizes, pending }: DrawState): boolean {
  const remaining = prizes.reduce((sum, prize) => sum + prize.remaining, 0);
  return (
    slots.length === remaining + 1 &&
    slots.filter((slot) => slot.kind === "blank").length === 1 &&
    prizes.every(
      (prize) => slots.filter((s) => s.kind === "prize" && s.prizeId === prize.id).length === prize.remaining,
    ) &&
    (pending === null || pending.slotIndex < slots.length)
  );
}

function queueMatches({ queue, participants }: DrawState): boolean {
  const waiting = new Set(participants.filter((p) => p.status === "waiting").map((p) => p.id));
  return isUnique(queue) && queue.length === waiting.size && queue.every((id) => waiting.has(id));
}

/** 형식뿐 아니라 추첨 규칙과도 맞는 상태만 돌려준다. 어긋나면 null이다. */
export function parseState(value: unknown): DrawState | null {
  if (!hasShape(value) || !withinLimits(value) || !recordsMatch(value)) return null;
  const remaining = value.prizes.reduce((sum, prize) => sum + prize.remaining, 0);

  if (value.phase === "setup") {
    const untouched =
      value.queue.length === 0 && value.slots.length === 0 && value.pending === null && value.records.length === 0;
    return untouched ? value : null;
  }
  if (!queueMatches(value)) return null;
  if (value.phase === "drawing") {
    return value.queue.length > 0 && remaining > 0 && boardMatches(value) ? value : null;
  }
  const ended = value.queue.length === 0 || remaining === 0;
  return ended && value.slots.length === 0 && value.pending === null ? value : null;
}
