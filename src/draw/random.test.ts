import { describe, expect, it } from "vitest";
import { createRandomInt, shuffle } from "./random";

const sequence = (...values: number[]) => {
  let index = 0;
  return () => values[index++]!;
};

describe("createRandomInt", () => {
  it("범위를 벗어난 값은 버리고 다시 뽑는다", () => {
    // 2^32 % 3 = 1 이므로 4294967295 하나만 버려야 한다
    expect(createRandomInt(sequence(4294967295, 5))(3)).toBe(2);
    expect(createRandomInt(sequence(4294967294))(3)).toBe(2);
  });

  it("2의 거듭제곱이면 어떤 값도 버리지 않는다", () => {
    expect(createRandomInt(sequence(4294967295))(4)).toBe(3);
  });

  it("1 미만이나 정수가 아닌 범위는 거부한다", () => {
    const randomInt = createRandomInt();
    expect(() => randomInt(0)).toThrow();
    expect(() => randomInt(1.5)).toThrow();
  });

  it("4칸에서 10만 번 뽑으면 칸마다 25% ± 1%p 안에 든다", () => {
    const randomInt = createRandomInt();
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 100_000; i++) counts[randomInt(4)]!++;
    for (const count of counts) {
      expect(count).toBeGreaterThan(24_000);
      expect(count).toBeLessThan(26_000);
    }
  });
});

describe("shuffle", () => {
  it("원본을 바꾸지 않고 같은 원소를 돌려준다", () => {
    const source = [1, 2, 3, 4, 5];
    const result = shuffle(source, createRandomInt());
    expect(source).toEqual([1, 2, 3, 4, 5]);
    expect([...result].sort()).toEqual(source);
  });

  it("세 원소의 여섯 순서가 고르게 나온다", () => {
    const randomInt = createRandomInt();
    const counts = new Map<string, number>();
    for (let i = 0; i < 60_000; i++) {
      const key = shuffle(["a", "b", "c"], randomInt).join("");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(9_400);
      expect(count).toBeLessThan(10_600);
    }
  });
});
