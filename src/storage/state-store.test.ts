import { beforeEach, describe, expect, it } from "vitest";
import { createState } from "../draw/draw";
import { addParticipants } from "../draw/roster";
import { createStateStore, STATE_KEY } from "./state-store";

class MemoryStorage {
  items = new Map<string, string>();
  getItem(key: string) { return this.items.get(key) ?? null; }
  setItem(key: string, value: string) { this.items.set(key, value); }
  removeItem(key: string) { this.items.delete(key); }
}

describe("createStateStore", () => {
  let storage: MemoryStorage;
  beforeEach(() => { storage = new MemoryStorage(); });

  it("저장한 상태를 불러오고, 지우면 남기지 않는다", () => {
    const store = createStateStore(() => storage);
    expect(store.load()).toEqual({ kind: "empty" });
    const { state } = addParticipants(createState(), "김민수");
    expect(store.save(state)).toBe(true);
    expect(store.load()).toEqual({ kind: "ok", state });
    store.clear();
    expect(storage.items.size).toBe(0);
  });

  it("손상된 데이터는 broken으로 알린다", () => {
    storage.setItem(STATE_KEY, "{깨짐");
    expect(createStateStore(() => storage).load()).toEqual({ kind: "broken" });
    storage.setItem(STATE_KEY, '{"phase":"setup"}');
    expect(createStateStore(() => storage).load()).toEqual({ kind: "broken" });
  });

  it("저장 공간을 쓸 수 없으면 save가 false를 돌려준다", () => {
    const blocked = createStateStore(() => { throw new Error("SecurityError"); });
    expect(blocked.save(createState())).toBe(false);
    expect(blocked.load()).toEqual({ kind: "empty" });
    storage.setItem = () => { throw new Error("QuotaExceededError"); };
    expect(createStateStore(() => storage).save(createState())).toBe(false);
  });
});
