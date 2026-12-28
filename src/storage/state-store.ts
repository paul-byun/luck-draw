import type { DrawState } from "../draw/types";
import { parseState } from "./validate";

export const STATE_KEY = "luck-draw:state";

export type LoadResult = { kind: "empty" } | { kind: "ok"; state: DrawState } | { kind: "broken" };

export type StateStore = {
  save(state: DrawState): boolean;
  load(): LoadResult;
  clear(): boolean;
};

type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** 저장 공간에 접근하는 것만으로도 예외가 나는 브라우저가 있어 함수로 받는다. */
export function createStateStore(getStorage: () => KeyValueStorage = () => window.localStorage): StateStore {
  return {
    save(state) {
      try {
        getStorage().setItem(STATE_KEY, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
    load() {
      let raw: string | null;
      try {
        raw = getStorage().getItem(STATE_KEY);
      } catch {
        return { kind: "empty" };
      }
      if (raw === null) return { kind: "empty" };
      try {
        const state = parseState(JSON.parse(raw));
        return state ? { kind: "ok", state } : { kind: "broken" };
      } catch {
        return { kind: "broken" };
      }
    },
    clear() {
      try {
        getStorage().removeItem(STATE_KEY);
        return true;
      } catch {
        return false;
      }
    },
  };
}
