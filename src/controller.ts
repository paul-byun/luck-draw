import { confirm, createState, draw, resetRecords, skipTurn, start, toggleReceived } from "./draw/draw";
import type { RandomInt } from "./draw/random";
import type { DrawState } from "./draw/types";
import type { StateStore } from "./storage/state-store";

export type Stage = "ready" | "spinning" | "revealed";

export type View = {
  state: DrawState;
  stage: Stage;
  notice: string | null;
  /** 저장된 데이터가 손상돼 사용자의 결정을 기다리는 중 */
  broken: boolean;
};

export type Controller = ReturnType<typeof createController>;

type Dependencies = {
  store: StateStore;
  randomInt: RandomInt;
  now: () => string;
  /** 원판을 해당 칸까지 돌리고, 멈추면 끝난다. */
  spin: (slotIndex: number) => Promise<void>;
};

const SAVE_FAILED =
  "브라우저에 저장하지 못해 진행하지 않았습니다. 시크릿 창이면 일반 창에서 열고, 저장 공간이 가득 찼는지 확인해 주세요";

const stageOf = (state: DrawState): Stage => (state.pending ? "revealed" : "ready");

export function createController({ store, randomInt, now, spin }: Dependencies) {
  const loaded = store.load();
  const initial = loaded.kind === "ok" ? loaded.state : createState();
  let view: View = { state: initial, stage: stageOf(initial), notice: null, broken: loaded.kind === "broken" };
  let changedElsewhere = false;
  const listeners = new Set<(view: View) => void>();

  function show(change: Partial<View>): void {
    view = { ...view, ...change };
    for (const listener of listeners) listener(view);
  }

  function commit(state: DrawState, stage: Stage): boolean {
    if (view.broken || state === view.state) return false;
    if (!store.save(state)) {
      show({ notice: SAVE_FAILED });
      return false;
    }
    show({ state, stage, notice: null });
    return true;
  }

  function syncFromStorage(): void {
    if (view.stage === "spinning") {
      changedElsewhere = true;
      return;
    }
    const latest = store.load();
    const state = latest.kind === "ok" ? latest.state : createState();
    show({ state, stage: stageOf(state), notice: null, broken: latest.kind === "broken" });
  }

  return {
    view: () => view,

    subscribe(listener: (view: View) => void): void {
      listeners.add(listener);
    },

    edit: (state: DrawState): boolean => view.stage !== "spinning" && commit(state, stageOf(state)),

    start: (): boolean => commit(start(view.state, randomInt), "ready"),

    async spin(): Promise<void> {
      if (view.stage !== "ready" || !commit(draw(view.state, randomInt), "spinning")) return;
      await spin(view.state.pending!.slotIndex);
      show({ stage: "revealed" });
      if (changedElsewhere) {
        changedElsewhere = false;
        syncFromStorage();
      }
    },

    confirm(): void {
      if (view.stage === "revealed") commit(confirm(view.state, randomInt, now), "ready");
    },

    skipTurn(): void {
      if (view.stage === "ready") commit(skipTurn(view.state), "ready");
    },

    /** 다음 사람이 도는 동안 경품을 건네는 일이 많아 회전 중에도 받는다. 뽑힌 결과는 건드리지 않는다. */
    toggleReceived(round: number): void {
      commit(toggleReceived(view.state, round, now), view.stage);
    },

    resetRecords(): void {
      if (view.stage !== "spinning") commit(resetRecords(view.state), "ready");
    },

    eraseAll(): void {
      if (view.stage === "spinning") return;
      if (store.clear()) show({ state: createState(), stage: "ready", notice: null, broken: false });
      else show({ notice: "저장된 기록을 지우지 못했습니다. 브라우저 설정에서 이 사이트의 데이터를 지워 주세요" });
    },

    syncFromStorage,
  };
}
