import { createIdSequence, labelLength, MAX_LABEL_LENGTH, normalizeLabel } from "./ids";
import type { DrawState } from "./types";

export const MAX_PRIZE_TOTAL = 23;

export type PrizeResult = { state: DrawState; error: string | null; duplicateId?: string };

export function totalQuantity(state: DrawState): number {
  return state.prizes.reduce((sum, prize) => sum + prize.total, 0);
}

function inputError(state: DrawState, name: string, quantity: number, otherTotal: number): string | null {
  if (state.phase !== "setup") return "추첨 중에는 경품을 바꿀 수 없습니다. 바꾸려면 초기화해 주세요";
  if (name === "") return "경품 이름을 입력해 주세요";
  if (labelLength(name) > MAX_LABEL_LENGTH) return `경품 이름은 ${MAX_LABEL_LENGTH}자까지 쓸 수 있습니다. 줄여 주세요`;
  if (!Number.isInteger(quantity) || quantity < 1) return "수량을 1 이상의 정수로 입력해 주세요";
  if (otherTotal + quantity > MAX_PRIZE_TOTAL) {
    return `경품은 모두 합쳐 ${MAX_PRIZE_TOTAL}개까지입니다. 지금 합계가 ${totalQuantity(state)}개이니 수량을 줄여 주세요`;
  }
  return null;
}

export function addPrize(state: DrawState, rawName: string, quantity: number): PrizeResult {
  const name = normalizeLabel(rawName);
  const error = inputError(state, name, quantity, totalQuantity(state));
  if (error) return { state, error };
  const duplicate = state.prizes.find((prize) => prize.name === name);
  if (duplicate) return { state, error: `${name}이(가) 이미 있습니다`, duplicateId: duplicate.id };
  const id = createIdSequence("g", state.prizes)();
  return {
    state: { ...state, prizes: [...state.prizes, { id, name, total: quantity, remaining: quantity }] },
    error: null,
  };
}

export function mergePrize(state: DrawState, rawName: string, quantity: number): PrizeResult {
  const existing = state.prizes.find((prize) => prize.name === normalizeLabel(rawName));
  if (!existing) return addPrize(state, rawName, quantity);
  const error = inputError(state, existing.name, quantity, totalQuantity(state));
  if (error) return { state, error };
  return replace(state, existing.id, existing.name, existing.total + quantity);
}

export function updatePrize(state: DrawState, id: string, rawName: string, quantity: number): PrizeResult {
  const name = normalizeLabel(rawName);
  const target = state.prizes.find((prize) => prize.id === id);
  if (!target) return { state, error: "이미 삭제된 경품입니다" };
  const error = inputError(state, name, quantity, totalQuantity(state) - target.total);
  if (error) return { state, error };
  if (state.prizes.some((prize) => prize.id !== id && prize.name === name)) {
    return { state, error: `같은 이름의 경품이 이미 있습니다: ${name}. 다른 이름을 쓰거나 그 경품의 수량을 바꿔 주세요` };
  }
  return replace(state, id, name, quantity);
}

function replace(state: DrawState, id: string, name: string, quantity: number): PrizeResult {
  const prizes = state.prizes.map((prize) =>
    prize.id === id ? { ...prize, name, total: quantity, remaining: quantity } : prize,
  );
  return { state: { ...state, prizes }, error: null };
}

export function removePrize(state: DrawState, id: string): DrawState {
  if (state.phase !== "setup") return state;
  return { ...state, prizes: state.prizes.filter((prize) => prize.id !== id) };
}
