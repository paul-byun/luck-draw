import { expect, type Page } from "@playwright/test";
import { confirm, createState, draw, start } from "../src/draw/draw";
import { addPrize } from "../src/draw/prizes";
import { createRandomInt } from "../src/draw/random";
import { addParticipants } from "../src/draw/roster";
import type { DrawState } from "../src/draw/types";

export const STATE_KEY = "luck-draw:state";
const randomInt = createRandomInt();

export function prepared(names: string[], prizes: [string, number][]): DrawState {
  let state = addParticipants(createState(), names.join("\n")).state;
  for (const [name, quantity] of prizes) state = addPrize(state, name, quantity).state;
  return state;
}

export const begun = (names: string[], prizes: [string, number][]) => start(prepared(names, prizes), randomInt);

export function advance(state: DrawState, rounds: number): DrawState {
  for (let i = 0; i < rounds && state.phase === "drawing"; i++) {
    state = confirm(draw(state, randomInt), randomInt, () => new Date().toISOString());
  }
  return state;
}

/** 다음 결과가 정해진 채로 확인을 기다리는 상태 */
export function awaiting(state: DrawState, kind: "prize" | "blank"): DrawState {
  return { ...state, pending: { slotIndex: state.slots.findIndex((slot) => slot.kind === kind) } };
}

export const people = (count: number) => Array.from({ length: count }, (_, i) => `참가자${i + 1}`);

export async function open(page: Page, state?: DrawState): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "yes");
      if (value) localStorage.setItem(key!, value);
    },
    [STATE_KEY, state ? JSON.stringify(state) : ""],
  );
  await page.goto("/");
  await expect(page.locator("main")).toBeVisible();
}

export async function saved(page: Page): Promise<DrawState> {
  return JSON.parse((await page.evaluate((key) => localStorage.getItem(key), STATE_KEY))!) as DrawState;
}

/** 포인터 끝 바로 아래에 실제로 그려진 칸의 번호 */
export function slotUnderPointer(page: Page): Promise<number> {
  return page.evaluate(() => {
    const box = document.querySelector(".wheel-pointer")!.getBoundingClientRect();
    const hit = document
      .elementsFromPoint(box.left + box.width / 2, box.bottom + 4)
      .find((element) => element.hasAttribute("data-slot"));
    return Number(hit?.getAttribute("data-slot") ?? -1);
  });
}
