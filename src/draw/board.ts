import { shuffle, type RandomInt } from "./random";
import type { Prize, Slot } from "./types";

/**
 * 남은 경품과 꽝을 원판에 놓는다. 수량이 많은 경품부터 한 칸씩 건너 채우면
 * 절반을 넘지 않는 경품은 서로 이웃하지 않는다. 마지막에 시작 위치와 방향을 섞는다.
 */
export function arrangeSlots(prizes: readonly Prize[], randomInt: RandomInt): Slot[] {
  const groups: Slot[][] = prizes
    .filter((prize) => prize.remaining > 0)
    .map((prize) => Array.from({ length: prize.remaining }, () => ({ kind: "prize", prizeId: prize.id })));
  groups.push([{ kind: "blank" }]);

  const ordered = shuffle(groups, randomInt)
    .sort((a, b) => b.length - a.length)
    .flat();
  const slots = new Array<Slot>(ordered.length);
  let position = 0;
  for (const slot of ordered) {
    slots[position] = slot;
    position += 2;
    if (position >= slots.length) position = 1;
  }

  const offset = randomInt(slots.length);
  const rotated = [...slots.slice(offset), ...slots.slice(0, offset)];
  return randomInt(2) === 0 ? rotated : rotated.reverse();
}
