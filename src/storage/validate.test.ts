import { describe, expect, it } from "vitest";
import { confirm, createState, draw, start } from "../draw/draw";
import { addPrize } from "../draw/prizes";
import { createRandomInt } from "../draw/random";
import { addNumberRange } from "../draw/roster";
import type { DrawState } from "../draw/types";
import { parseState } from "./validate";

const randomInt = createRandomInt();
const now = () => "2026-12-23T00:00:00.000Z";

function started(people = 6): DrawState {
  let state = addNumberRange(createState(), 1, people).state;
  state = addPrize(state, "쿠폰", 3).state;
  return start(state, randomInt);
}
const roundTrip = (state: DrawState) => parseState(JSON.parse(JSON.stringify(state)));

describe("parseState", () => {
  it("모든 단계의 상태를 그대로 되살린다", () => {
    let state = started();
    expect(roundTrip(createState())).toEqual(createState());
    while (state.phase === "drawing") {
      expect(roundTrip(state)).toEqual(state);
      state = draw(state, randomInt);
      expect(roundTrip(state)).toEqual(state);
      state = confirm(state, randomInt, now);
    }
    expect(roundTrip(state)).toEqual(state);
  });

  const wonAt = () => {
    let state = started();
    while (!state.participants.some((p) => p.status === "won")) state = confirm(draw(state, randomInt), randomInt, now);
    return state;
  };

  const broken: [string, () => unknown][] = [
    ["객체가 아님", () => "x"],
    ["null", () => null],
    ["필드 누락", () => ({ phase: "setup" })],
    ["모르는 단계", () => ({ ...started(), phase: "paused" })],
    ["칸 수가 맞지 않음", () => ({ ...started(), slots: started().slots.slice(1) })],
    ["꽝이 두 칸", () => ({ ...started(), slots: started().slots.map(() => ({ kind: "blank" })) })],
    ["범위를 벗어난 결과", () => ({ ...started(), pending: { slotIndex: 99 } })],
    ["대기열에 없는 사람", () => ({ ...started(), queue: ["p999"] })],
    ["대기열 중복", () => { const s = started(); return { ...s, queue: [...s.queue, s.queue[0]] }; }],
    ["당첨자가 대기열에 있음", () => { const s = wonAt(); return { ...s, queue: [...s.queue, s.participants.find((p) => p.status === "won")!.id] }; }],
    ["당첨 표시를 지움", () => { const s = wonAt(); return { ...s, participants: s.participants.map((p) => ({ ...p, status: "waiting" })) }; }],
    ["남은 수량을 되돌림", () => { const s = wonAt(); return { ...s, prizes: s.prizes.map((p) => ({ ...p, remaining: p.total })) }; }],
    ["중복 이름", () => { const s = started(); return { ...s, participants: s.participants.map((p) => ({ ...p, label: "가" })) }; }],
    ["수량이 음수", () => ({ ...createState(), prizes: [{ id: "g1", name: "쿠폰", total: -1, remaining: -1 }] })],
    ["경품 합계 초과", () => ({ ...createState(), prizes: [{ id: "g1", name: "쿠폰", total: 24, remaining: 24 }] })],
  ];
  it.each(broken)("거부: %s", (_, make) => {
    expect(parseState(make())).toBeNull();
  });
});
