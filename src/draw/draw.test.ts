import { describe, expect, it } from "vitest";
import { arrangeSlots } from "./board";
import {
  confirm, createState, currentParticipant, draw, losers, resetRecords, skipTurn, start, startBlocker,
  toggleReceived, winners,
} from "./draw";
import { addPrize } from "./prizes";
import { createRandomInt, type RandomInt } from "./random";
import { addNumberRange, addParticipants } from "./roster";
import type { DrawState } from "./types";

const now = () => "2026-12-23T00:00:00.000Z";
const secure = createRandomInt();

function setup(names: string, prizes: [string, number][]): DrawState {
  let state = addParticipants(createState(), names).state;
  for (const [name, quantity] of prizes) state = addPrize(state, name, quantity).state;
  return state;
}

const label = (state: DrawState, id: string) => state.participants.find((p) => p.id === id)!.label;
const queueLabels = (state: DrawState) => state.queue.map((id) => label(state, id)).join(" ");
const remaining = (state: DrawState) => state.prizes.reduce((sum, p) => sum + p.remaining, 0);
const blanks = (state: DrawState) => state.slots.filter((s) => s.kind === "blank").length;

function slotNames(state: DrawState): string[] {
  return state.slots
    .map((s) => (s.kind === "blank" ? "꽝" : state.prizes.find((p) => p.id === s.prizeId)!.name))
    .sort();
}

function drawNamed(state: DrawState, target: string): DrawState {
  const index = state.slots.findIndex((s) =>
    s.kind === "blank" ? target === "꽝" : state.prizes.find((p) => p.id === s.prizeId)!.name === target,
  );
  return draw(state, () => index);
}

describe("3장 예시", () => {
  it("칸 수, 각도, 명단, 남은 경품이 표와 같다", () => {
    let state = start(setup("A, B, C, D, E", [["커피", 2], ["텀블러", 1]]), secure);
    const byLabel = new Map(state.participants.map((p) => [p.label, p.id]));
    state = { ...state, queue: ["A", "B", "C", "D", "E"].map((l) => byLabel.get(l)!) };

    const rounds = [
      { turn: "A", slots: ["꽝", "커피", "커피", "텀블러"], angle: 90, result: "커피", queue: "B C D E", left: 2 },
      { turn: "B", slots: ["꽝", "커피", "텀블러"], angle: 120, result: "꽝", queue: "C D E B", left: 2 },
      { turn: "C", slots: ["꽝", "커피", "텀블러"], angle: 120, result: "텀블러", queue: "D E B", left: 1 },
      { turn: "D", slots: ["꽝", "커피"], angle: 180, result: "커피", queue: "E B", left: 0 },
    ];
    for (const round of rounds) {
      expect(state.phase).toBe("drawing");
      expect(currentParticipant(state)!.label).toBe(round.turn);
      expect(slotNames(state)).toEqual([...round.slots].sort());
      expect(360 / state.slots.length).toBe(round.angle);
      state = confirm(drawNamed(state, round.result), secure, now);
      expect(queueLabels(state)).toBe(round.queue);
      expect(remaining(state)).toBe(round.left);
    }
    expect(state.phase).toBe("finished");
    expect(winners(state).map((w) => `${w.participant.label}:${w.prize.name}`)).toEqual(["A:커피", "C:텀블러", "D:커피"]);
    expect(losers(state).map((p) => p.label).sort()).toEqual(["B", "E"]);
  });
});

function playToEnd(state: DrawState): DrawState {
  let guard = 0;
  while (state.phase === "drawing") {
    expect(blanks(state)).toBe(1);
    expect(state.slots).toHaveLength(remaining(state) + 1);
    state = confirm(draw(state, secure), secure, now);
    if (++guard > 5000) throw new Error("끝나지 않음");
  }
  return state;
}

describe("끝까지 진행", () => {
  it("50명, 23개면 당첨자가 23명이고 중복이 없다", () => {
    let state = addNumberRange(createState(), 1, 50).state;
    state = addPrize(state, "쿠폰", 20).state;
    state = addPrize(state, "텀블러", 3).state;
    const end = playToEnd(start(state, secure));
    const ids = winners(end).map((w) => w.participant.id);
    expect(ids).toHaveLength(23);
    expect(new Set(ids).size).toBe(23);
    expect(losers(end)).toHaveLength(27);
    expect(remaining(end)).toBe(0);
  });

  it("3명, 5개면 모두 당첨되고 2개가 남는다", () => {
    const end = playToEnd(start(setup("가, 나, 다", [["쿠폰", 5]]), secure));
    expect(winners(end)).toHaveLength(3);
    expect(remaining(end)).toBe(2);
    expect(end.phase).toBe("finished");
  });
});

describe("시작", () => {
  it("참가자나 경품이 없으면 이유를 알려주고 시작하지 않는다", () => {
    expect(startBlocker(createState())).not.toBeNull();
    expect(startBlocker(setup("가", []))).toContain("경품");
    expect(startBlocker(setup("", [["쿠폰", 1]]))).toContain("참가자");
    expect(startBlocker(setup("가", [["쿠폰", 1]]))).toBeNull();
    const empty = createState();
    expect(start(empty, secure)).toBe(empty);
  });

  it("차례를 섞는다", () => {
    const state = setup("가, 나, 다", [["쿠폰", 1]]);
    const alwaysFirst: RandomInt = () => 0;
    const started = start(state, alwaysFirst);
    expect(started.queue).not.toEqual(state.participants.map((p) => p.id));
    expect([...started.queue].sort()).toEqual(state.participants.map((p) => p.id).sort());
  });
});

describe("확인 처리", () => {
  const started = () => start(setup("가, 나", [["쿠폰", 2]]), secure);

  it("연달아 확인해도 한 번만 기록한다", () => {
    const once = confirm(draw(started(), secure), secure, now);
    expect(confirm(once, secure, now)).toBe(once);
    expect(once.records).toHaveLength(1);
  });

  it("확인 전에는 다시 뽑거나 차례를 미룰 수 없다", () => {
    const drawn = draw(started(), secure);
    expect(draw(drawn, secure)).toBe(drawn);
    expect(skipTurn(drawn)).toBe(drawn);
  });

  it("당첨자가 대기열에 들어 있어도 뽑지 않는다", () => {
    const state = started();
    const forced = {
      ...state,
      participants: state.participants.map((p) => (p.id === state.queue[0] ? { ...p, status: "won" as const } : p)),
    };
    expect(draw(forced, secure)).toBe(forced);
  });

  it("당첨 뒤 확인 단계에서도 이미 당첨된 참가자를 기록하지 않는다", () => {
    const drawn = drawNamed(started(), "쿠폰");
    const forced = {
      ...drawn,
      participants: drawn.participants.map((p) => (p.id === drawn.queue[0] ? { ...p, status: "won" as const } : p)),
    };
    expect(confirm(forced, secure, now)).toBe(forced);
  });
});

describe("그 밖의 진행", () => {
  it("차례를 맨 뒤로 보낸다", () => {
    const state = start(setup("가, 나, 다", [["쿠폰", 1]]), secure);
    expect(skipTurn(state).queue).toEqual([...state.queue.slice(1), state.queue[0]]);
  });

  it("수령 표시를 켜고 끈다. 꽝 기록에는 표시하지 않는다", () => {
    let state = start(setup("가, 나", [["쿠폰", 2]]), secure);
    state = confirm(drawNamed(state, "꽝"), secure, now);
    state = confirm(drawNamed(state, "쿠폰"), secure, now);
    expect(toggleReceived(state, 1, now)).toBe(state);
    const received = toggleReceived(state, 2, now);
    expect(received.records[1]!.receivedAt).toBe(now());
    expect(toggleReceived(received, 2, now).records[1]!.receivedAt).toBeNull();
  });

  it("기록만 지우면 명단과 경품이 처음 수량으로 돌아온다", () => {
    const end = playToEnd(start(setup("가, 나", [["쿠폰", 1]]), secure));
    const reset = resetRecords(end);
    expect(reset).toMatchObject({ phase: "setup", queue: [], slots: [], pending: null, records: [] });
    expect(reset.participants.every((p) => p.status === "waiting")).toBe(true);
    expect(reset.prizes[0]).toMatchObject({ total: 1, remaining: 1 });
  });
});

describe("arrangeSlots", () => {
  const touching = (keys: string[]) => keys.filter((key, i) => key === keys[(i + 1) % keys.length]).length;

  it.each([
    [[2, 2, 2]],
    [[5, 5, 5, 5, 3]],
    [[11, 11]],
    [[12, 11]],
    [[3, 2]],
  ])("떨어뜨릴 수 있으면 같은 경품이 이웃하지 않는다: %j", (counts) => {
    const prizes = counts.map((remaining, i) => ({ id: `g${i}`, name: `${i}`, total: remaining, remaining }));
    for (let i = 0; i < 200; i++) {
      const slots = arrangeSlots(prizes, secure);
      expect(slots).toHaveLength(counts.reduce((a, b) => a + b, 0) + 1);
      expect(touching(slots.map((s) => (s.kind === "blank" ? "꽝" : s.prizeId)))).toBe(0);
    }
  });

  it("절반을 넘는 경품은 피할 수 없는 만큼만 이웃한다", () => {
    const prizes = [{ id: "g1", name: "쿠폰", total: 5, remaining: 5 }, { id: "g2", name: "컵", total: 1, remaining: 1 }];
    const slots = arrangeSlots(prizes, secure);
    expect(touching(slots.map((s) => (s.kind === "blank" ? "꽝" : s.prizeId)))).toBe(3);
  });

  it("꽝의 위치가 고정되지 않는다", () => {
    const prizes = [{ id: "g1", name: "쿠폰", total: 3, remaining: 3 }];
    const positions = new Set<number>();
    for (let i = 0; i < 200; i++) positions.add(arrangeSlots(prizes, secure).findIndex((s) => s.kind === "blank"));
    expect(positions.size).toBe(4);
  });
});
