import { createIdSequence, labelLength, MAX_LABEL_LENGTH, normalizeLabel } from "./ids";
import type { DrawState, Participant } from "./types";

export const MAX_PARTICIPANTS = 500;

export type InputResult = {
  state: DrawState;
  added: number;
  errors: string[];
  /** 등록하지 못해 고쳐서 다시 넣어야 하는 값. 개인정보로 보이는 값은 담지 않는다. */
  rejected: string[];
};

const PERSONAL_NUMBERS = [
  /\d{6}[-.\s]*[1-8]\d{6}/,
  /(?:\+?82[-.\s]*|0)1[016789][-.\s]*\d{3,4}[-.\s]*\d{4}/,
  /0\d{1,2}[-.\s)]+\d{3,4}[-.\s]+\d{4}/,
];

function looksPersonal(label: string): boolean {
  const text = label.normalize("NFKC").replace(/[‐-―−]/g, "-");
  return PERSONAL_NUMBERS.some((pattern) => pattern.test(text));
}

function listed(values: string[]): string {
  const shown = values.slice(0, 5).join(", ");
  return values.length > 5 ? `${shown} 외 ${values.length - 5}건` : shown;
}

function register(state: DrawState, labels: string[]): InputResult {
  const nextId = createIdSequence("p", state.participants);
  const taken = new Set(state.participants.map((p) => p.label));
  const added: Participant[] = [];
  const duplicates: string[] = [];
  const tooLong: string[] = [];
  const overflow: string[] = [];
  let personal = 0;

  for (const label of labels) {
    if (looksPersonal(label)) personal++;
    else if (labelLength(label) > MAX_LABEL_LENGTH) tooLong.push(label);
    else if (taken.has(label)) duplicates.push(label);
    else if (state.participants.length + added.length >= MAX_PARTICIPANTS) overflow.push(label);
    else {
      taken.add(label);
      added.push({ id: nextId(), label, status: "waiting" });
    }
  }

  const errors: string[] = [];
  if (personal > 0) {
    errors.push(`주민등록번호나 전화번호로 보이는 값 ${personal}건은 등록하지 않았습니다. 이름이나 참가 번호만 넣어 주세요`);
  }
  if (duplicates.length > 0) {
    errors.push(`이미 있는 값입니다: ${listed([...new Set(duplicates)])}. 다른 사람이면 김민수(영업)처럼 소속을 붙여 주세요`);
  }
  if (tooLong.length > 0) {
    errors.push(`${MAX_LABEL_LENGTH}자가 넘습니다: ${listed(tooLong)}. 줄여서 다시 넣어 주세요`);
  }
  if (overflow.length > 0) {
    errors.push(`참가자는 ${MAX_PARTICIPANTS}명까지 넣을 수 있습니다. ${overflow.length}명은 등록하지 않았습니다`);
  }

  return {
    state: added.length > 0 ? { ...state, participants: [...state.participants, ...added] } : state,
    added: added.length,
    errors,
    rejected: [...new Set(duplicates), ...tooLong, ...overflow],
  };
}

function refuse(state: DrawState, error: string): InputResult {
  return { state, added: 0, errors: [error], rejected: [] };
}

const LOCKED = "추첨 중에는 명단을 바꿀 수 없습니다. 바꾸려면 초기화해 주세요";

export function addParticipants(state: DrawState, text: string): InputResult {
  if (state.phase !== "setup") return refuse(state, LOCKED);
  const labels = text.split(/[\r\n,，]+/).map(normalizeLabel).filter((label) => label !== "");
  if (labels.length === 0) return refuse(state, "이름을 입력해 주세요");
  return register(state, labels);
}

export function addNumberRange(state: DrawState, from: number, to: number): InputResult {
  if (state.phase !== "setup") return refuse(state, LOCKED);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to < 0) {
    return refuse(state, "시작 번호와 끝 번호를 0 이상의 정수로 입력해 주세요");
  }
  if (from > to) return refuse(state, "끝 번호가 시작 번호보다 작습니다. 두 번호를 확인해 주세요");
  const count = to - from + 1;
  if (count > MAX_PARTICIPANTS) {
    return refuse(state, `한 번에 ${MAX_PARTICIPANTS}명까지 만들 수 있습니다. 번호 범위를 줄여 주세요`);
  }
  return register(state, Array.from({ length: count }, (_, i) => String(from + i)));
}

export function removeParticipant(state: DrawState, id: string): DrawState {
  if (state.phase !== "setup") return state;
  return { ...state, participants: state.participants.filter((p) => p.id !== id) };
}

export function clearParticipants(state: DrawState): DrawState {
  return state.phase === "setup" ? { ...state, participants: [] } : state;
}
