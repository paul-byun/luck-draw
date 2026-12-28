import { describe, expect, it } from "vitest";
import { arrangeSlots } from "../draw/board";
import { createRandomInt } from "../draw/random";
import type { Slot } from "../draw/types";
import { fitLabel, restRotation, slotAtPointer, slotTones, targetRotation, textWidth, WHEEL_TEXT } from "./geometry";

describe("targetRotation", () => {
  it("2~24칸 모든 칸에서 포인터가 뽑힌 칸을 가리키고 가장자리 10% 안에 멈추지 않는다", () => {
    for (let count = 2; count <= 24; count++) {
      const slice = 360 / count;
      for (let index = 0; index < count; index++) {
        for (const unit of [0, 0.37, 0.999999]) {
          for (const current of [0, 123.4, 5000]) {
            const rotation = targetRotation(index, count, current, unit);
            expect(slotAtPointer(rotation, count)).toBe(index);
            const inside = ((((-rotation % 360) + 360) % 360) - index * slice) / slice;
            expect(inside).toBeGreaterThan(0.1);
            expect(inside).toBeLessThan(0.9);
            expect(rotation - current).toBeGreaterThanOrEqual(5 * 360);
          }
        }
      }
    }
  });

  it("쉬는 자리는 칸의 한가운데다", () => {
    expect(slotAtPointer(restRotation(3, 8), 8)).toBe(3);
    expect(restRotation(0, 4)).toBe(-45);
  });
});

describe("slotTones", () => {
  const toneConflicts = (slots: Slot[]) => {
    const tones = slotTones(slots);
    return tones.filter((tone, i) => tone === tones[(i + 1) % tones.length]).length;
  };

  it("같은 경품만 있어도 이웃한 칸의 색이 다르다", () => {
    for (let count = 1; count <= 23; count++) {
      const prizes = [{ id: "g1", name: "쿠폰", total: count, remaining: count }];
      expect(toneConflicts(arrangeSlots(prizes, createRandomInt()))).toBe(0);
    }
  });
});

describe("fitLabel", () => {
  const names = ["컵", "커피 쿠폰", "가".repeat(20), "스타벅스 아메리카노 기프티콘 두 장", "WWWWWWWWWWWWWWWWWWWW"];

  it("모든 칸 수에서 글자가 칸 밖으로 나가지 않는다", () => {
    for (let count = 2; count <= 24; count++) {
      const halfAngle = Math.PI / count;
      for (const name of names) {
        const label = fitLabel(name, count);
        const width = Math.max(...label.lines.map(textWidth)) * label.size;
        const height = label.lines.length * label.size * WHEEL_TEXT.leading;
        expect(label.lines.join("").replaceAll(" ", "")).toBe(name.replaceAll(" ", ""));
        if (label.direction === "radial") {
          const inner = WHEEL_TEXT.outer - width;
          expect(inner).toBeGreaterThanOrEqual(WHEEL_TEXT.inner - 0.01);
          expect(height / 2).toBeLessThanOrEqual(inner * Math.tan(halfAngle) + 0.01);
        } else {
          const bottom = WHEEL_TEXT.center - height / 2;
          if (count > 2) expect(width / 2).toBeLessThanOrEqual(bottom * Math.tan(halfAngle) + 0.01);
          expect(Math.hypot(width / 2, WHEEL_TEXT.center + height / 2)).toBeLessThanOrEqual(WHEEL_TEXT.outer + 0.01);
        }
      }
    }
  });
});
