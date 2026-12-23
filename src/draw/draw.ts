import { arrangeSlots } from "./board";
import { shuffle, type RandomInt } from "./random";
import type { DrawRecord, DrawState, Participant, Prize } from "./types";

export function createState(): DrawState {
  return { phase: "setup", participants: [], queue: [], prizes: [], slots: [], pending: null, records: [] };
}

export function currentParticipant(state: DrawState): Participant | undefined {
  return state.participants.find((participant) => participant.id === state.queue[0]);
}

export function pendingPrize(state: DrawState): Prize | null {
  const slot = state.pending ? state.slots[state.pending.slotIndex] : undefined;
  if (slot?.kind !== "prize") return null;
  return state.prizes.find((prize) => prize.id === slot.prizeId) ?? null;
}

export function startBlocker(state: DrawState): string | null {
  const missing: string[] = [];
  if (state.participants.length === 0) missing.push("참가자");
  if (state.prizes.length === 0) missing.push("경품");
  if (missing.length === 0) return null;
  return `${missing.join("와 ")}${missing.at(-1) === "경품" ? "을" : "를"} 넣으면 시작할 수 있습니다`;
}

export function start(state: DrawState, randomInt: RandomInt): DrawState {
  if (state.phase !== "setup" || startBlocker(state)) return state;
  return {
    ...state,
    phase: "drawing",
    queue: shuffle(state.participants.map((participant) => participant.id), randomInt),
    slots: arrangeSlots(state.prizes, randomInt),
    pending: null,
    records: [],
  };
}

export function draw(state: DrawState, randomInt: RandomInt): DrawState {
  if (state.phase !== "drawing" || state.pending) return state;
  if (currentParticipant(state)?.status !== "waiting") return state;
  return { ...state, pending: { slotIndex: randomInt(state.slots.length) } };
}

export function confirm(state: DrawState, randomInt: RandomInt, now: () => string): DrawState {
  if (state.phase !== "drawing" || !state.pending) return state;
  const participant = currentParticipant(state);
  const slot = state.slots[state.pending.slotIndex];
  if (participant?.status !== "waiting" || !slot) return state;

  const record: DrawRecord = {
    round: state.records.length + 1,
    participantId: participant.id,
    prizeId: slot.kind === "prize" ? slot.prizeId : null,
    drawnAt: now(),
    receivedAt: null,
  };
  const records = [...state.records, record];
  const others = state.queue.slice(1);

  if (slot.kind === "blank") {
    return { ...state, records, queue: [...others, participant.id], pending: null };
  }

  const prizes = state.prizes.map((prize) =>
    prize.id === slot.prizeId ? { ...prize, remaining: prize.remaining - 1 } : prize,
  );
  const finished = others.length === 0 || prizes.every((prize) => prize.remaining === 0);
  return {
    phase: finished ? "finished" : "drawing",
    participants: state.participants.map((p) => (p.id === participant.id ? { ...p, status: "won" } : p)),
    queue: others,
    prizes,
    slots: finished ? [] : arrangeSlots(prizes, randomInt),
    pending: null,
    records,
  };
}

export function skipTurn(state: DrawState): DrawState {
  if (state.phase !== "drawing" || state.pending || state.queue.length < 2) return state;
  return { ...state, queue: [...state.queue.slice(1), state.queue[0]!] };
}

export function toggleReceived(state: DrawState, round: number, now: () => string): DrawState {
  const target = state.records.find((record) => record.round === round);
  if (!target?.prizeId) return state;
  const receivedAt = target.receivedAt ? null : now();
  return {
    ...state,
    records: state.records.map((record) => (record === target ? { ...record, receivedAt } : record)),
  };
}

export function resetRecords(state: DrawState): DrawState {
  return {
    ...createState(),
    participants: state.participants.map((participant) => ({ ...participant, status: "waiting" })),
    prizes: state.prizes.map((prize) => ({ ...prize, remaining: prize.total })),
  };
}

export type Win = { order: number; record: DrawRecord; participant: Participant; prize: Prize };

export function winners(state: DrawState): Win[] {
  const participants = new Map(state.participants.map((participant) => [participant.id, participant]));
  const prizes = new Map(state.prizes.map((prize) => [prize.id, prize]));
  const wins: Win[] = [];
  for (const record of state.records) {
    const participant = participants.get(record.participantId);
    const prize = record.prizeId ? prizes.get(record.prizeId) : undefined;
    if (participant && prize) wins.push({ order: wins.length + 1, record, participant, prize });
  }
  return wins;
}

export function losers(state: DrawState): Participant[] {
  return state.participants.filter((participant) => participant.status === "waiting");
}
