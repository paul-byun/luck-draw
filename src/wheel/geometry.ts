import type { Slot } from "../draw/types";

const FULL_TURNS = 6;
const EDGE_MARGIN = 0.12;

const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

/** 칸 i는 12시 방향에서 시계 방향으로 i번째 조각이다. 포인터는 12시에 고정돼 있다. */
export function slotAtPointer(rotation: number, count: number): number {
  return Math.floor(wrap(-rotation) / (360 / count)) % count;
}

/** unit(0 이상 1 미만)으로 칸 안의 어디에 멈출지 정한다. */
export function targetRotation(index: number, count: number, current: number, unit: number): number {
  const inside = EDGE_MARGIN + (1 - 2 * EDGE_MARGIN) * unit;
  const landing = wrap(-(index + inside) * (360 / count));
  return current + FULL_TURNS * 360 + wrap(landing - current);
}

export function restRotation(index: number, count: number): number {
  return -(index + 0.5) * (360 / count);
}

export type Tone = "red" | "yellow" | "blue" | "white" | "blank";
const PRIZE_TONES = ["red", "yellow", "blue", "white"] as const;

/** 꽝 다음 칸부터 네 색을 돌려 쓴다. 처음과 끝은 꽝이 갈라 주므로 이웃한 색이 겹치지 않는다. */
export function slotTones(slots: readonly Slot[]): Tone[] {
  const blank = slots.findIndex((slot) => slot.kind === "blank");
  return slots.map((_, index) => {
    const distance = (index - blank + slots.length) % slots.length;
    return distance === 0 ? "blank" : PRIZE_TONES[(distance - 1) % PRIZE_TONES.length]!;
  });
}

/** 반지름 500인 원판에서 글자가 놓이는 범위 */
export const WHEEL_TEXT = { outer: 412, inner: 130, center: 325, leading: 1.12, max: 92 } as const;

const FLAT_LIMIT = 6;

export type WheelLabel = { lines: string[]; size: number; direction: "flat" | "radial" };

/** 글자 크기를 1로 봤을 때의 너비. 실제보다 조금 넓게 잡는다. */
export function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (/[ -~]/.test(char) ? (/[A-Z@%&mw]/.test(char) ? 0.95 : 0.65) : 1), 0);
}

function splitInTwo(name: string): string[] | null {
  const chars = [...name];
  if (chars.length < 4) return null;
  const middle = chars.length / 2;
  const spaces = chars.flatMap((char, i) => (char === " " ? [i] : []));
  const nearest = spaces.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  if (nearest !== undefined && Math.abs(nearest - middle) <= chars.length / 4) {
    return [chars.slice(0, nearest).join(""), chars.slice(nearest + 1).join("")];
  }
  const cut = Math.ceil(middle);
  return [chars.slice(0, cut).join("").trim(), chars.slice(cut).join("").trim()];
}

function largestSize(fits: (size: number) => boolean): number {
  let low = 0;
  let high: number = WHEEL_TEXT.max;
  if (fits(high)) return high;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

export function fitLabel(name: string, count: number): WheelLabel {
  const slope = count > 2 ? Math.tan(Math.PI / count) : Infinity;
  const direction = count <= FLAT_LIMIT ? "flat" : "radial";
  const { outer, inner, center, leading } = WHEEL_TEXT;

  const measure = (lines: string[]): WheelLabel => {
    const em = Math.max(...lines.map(textWidth));
    const size = largestSize((candidate) => {
      const width = em * candidate;
      const height = lines.length * candidate * leading;
      if (direction === "radial") {
        const start = outer - width;
        return start >= inner && height / 2 <= start * slope;
      }
      return width / 2 <= (center - height / 2) * slope && Math.hypot(width / 2, center + height / 2) <= outer;
    });
    return { lines, size, direction };
  };

  const single = measure([name]);
  const halves = splitInTwo(name);
  if (!halves) return single;
  const double = measure(halves);
  return double.size > single.size * 1.15 ? double : single;
}
