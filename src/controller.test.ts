import { describe, expect, it } from "vitest";
import { createController } from "./controller";
import { createState, start } from "./draw/draw";
import { addPrize } from "./draw/prizes";
import { createRandomInt } from "./draw/random";
import { addParticipants } from "./draw/roster";
import type { DrawState } from "./draw/types";
import type { LoadResult, StateStore } from "./storage/state-store";

const randomInt = createRandomInt();

function ready(): DrawState {
  const { state } = addParticipants(createState(), "가, 나, 다");
  return start(addPrize(state, "쿠폰", 2).state, randomInt);
}

function harness(initial: LoadResult) {
  const log: string[] = [];
  let saved: LoadResult = initial;
  let failing = false;
  let stop: () => void = () => {};
  const store: StateStore = {
    save(state) {
      if (failing) return false;
      saved = { kind: "ok", state };
      log.push(state.pending ? "save:pending" : "save");
      return true;
    },
    load: () => saved,
    clear() {
      saved = { kind: "empty" };
      return true;
    },
  };
  const controller = createController({
    store,
    randomInt,
    now: () => "2026-12-23T00:00:00.000Z",
    spin: (slotIndex) => {
      log.push(`spin:${slotIndex}`);
      return new Promise<void>((resolve) => { stop = resolve; });
    },
  });
  return {
    controller, log,
    stop: async () => { stop(); await Promise.resolve(); await Promise.resolve(); },
    fail: (value: boolean) => { failing = value; },
    replaceSaved: (value: LoadResult) => { saved = value; },
    saved: () => saved,
  };
}

describe("createController", () => {
  it("회전보다 먼저 결과를 저장하고, 저장한 칸으로 돌린다", async () => {
    const h = harness({ kind: "ok", state: ready() });
    void h.controller.spin();
    const slotIndex = h.controller.view().state.pending!.slotIndex;
    expect(h.log).toEqual(["save:pending", `spin:${slotIndex}`]);
    expect(h.controller.view().stage).toBe("spinning");
    await h.stop();
    expect(h.controller.view().stage).toBe("revealed");
  });

  it("저장하지 못하면 돌리지 않고 이유를 알린다", () => {
    const h = harness({ kind: "ok", state: ready() });
    h.fail(true);
    void h.controller.spin();
    expect(h.log).toEqual([]);
    expect(h.controller.view()).toMatchObject({ stage: "ready", state: { pending: null } });
    expect(h.controller.view().notice).toContain("저장");
  });

  it("회전 중에는 돌리기, 확인, 순서 미루기, 초기화가 듣지 않는다", async () => {
    const h = harness({ kind: "ok", state: ready() });
    void h.controller.spin();
    const during = h.controller.view().state;
    void h.controller.spin();
    h.controller.confirm();
    h.controller.skipTurn();
    h.controller.resetRecords();
    h.controller.eraseAll();
    expect(h.controller.view().state).toBe(during);
    expect(h.log.filter((entry) => entry.startsWith("spin"))).toHaveLength(1);
  });

  it("확인을 연달아 눌러도 한 번만 기록한다", async () => {
    const h = harness({ kind: "ok", state: ready() });
    void h.controller.spin();
    await h.stop();
    h.controller.confirm();
    h.controller.confirm();
    expect(h.controller.view().state.records).toHaveLength(1);
    expect(h.controller.view().stage).toBe("ready");
  });

  it("확인을 저장하지 못하면 결과 표시에 머물러 다시 누를 수 있다", async () => {
    const h = harness({ kind: "ok", state: ready() });
    void h.controller.spin();
    await h.stop();
    h.fail(true);
    h.controller.confirm();
    expect(h.controller.view()).toMatchObject({ stage: "revealed", state: { records: [] } });
    h.fail(false);
    h.controller.confirm();
    expect(h.controller.view().state.records).toHaveLength(1);
    expect(h.controller.view().notice).toBeNull();
  });

  it("회전 중에 새로고침하면 다시 뽑지 않고 저장된 결과를 보여준다", () => {
    const first = harness({ kind: "ok", state: ready() });
    void first.controller.spin();
    const second = harness(first.saved());
    expect(second.controller.view().stage).toBe("revealed");
    expect(second.controller.view().state.pending).toEqual(first.controller.view().state.pending);
    void second.controller.spin();
    expect(second.log).toEqual([]);
  });

  it("다음 사람이 도는 동안에도 수령을 표시할 수 있고, 회전 결과는 바뀌지 않는다", async () => {
    const h = harness({ kind: "ok", state: ready() });
    while (!h.controller.view().state.records.some((record) => record.prizeId)) {
      void h.controller.spin();
      await h.stop();
      h.controller.confirm();
    }
    const { round } = h.controller.view().state.records.find((record) => record.prizeId)!;
    void h.controller.spin();
    const { pending, slots } = h.controller.view().state;
    h.controller.toggleReceived(round);
    const view = h.controller.view();
    expect(view.stage).toBe("spinning");
    expect(view.state.pending).toBe(pending);
    expect(view.state.slots).toBe(slots);
    expect(h.saved()).toMatchObject({ kind: "ok", state: { pending, records: view.state.records } });
    expect(view.state.records[round - 1]!.receivedAt).not.toBeNull();
    await h.stop();
    expect(h.controller.view().stage).toBe("revealed");
  });

  it("손상된 저장 데이터는 사용자가 지우기 전까지 덮어쓰지 않는다", () => {
    const h = harness({ kind: "broken" });
    expect(h.controller.view().broken).toBe(true);
    expect(h.controller.edit(addParticipants(h.controller.view().state, "가").state)).toBe(false);
    expect(h.saved()).toEqual({ kind: "broken" });
    h.controller.eraseAll();
    expect(h.controller.view().broken).toBe(false);
    expect(h.saved()).toEqual({ kind: "empty" });
  });

  it("다른 탭에서 진행한 내용을 받아들인다. 회전 중이면 멈춘 뒤에 받는다", async () => {
    const h = harness({ kind: "ok", state: ready() });
    const other = ready();
    h.replaceSaved({ kind: "ok", state: other });
    h.controller.syncFromStorage();
    expect(h.controller.view().state).toBe(other);

    void h.controller.spin();
    const later = ready();
    h.replaceSaved({ kind: "ok", state: later });
    h.controller.syncFromStorage();
    expect(h.controller.view().state).not.toBe(later);
    await h.stop();
    expect(h.controller.view()).toMatchObject({ stage: "ready" });
    expect(h.controller.view().state).toBe(later);
  });
});
