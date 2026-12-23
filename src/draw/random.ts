export type RandomInt = (max: number) => number;

const UINT32_RANGE = 2 ** 32;

function secureUint32(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

/** 0 이상 max 미만의 정수를 고르게 뽑는다. max의 배수로 나누어떨어지지 않는 끝부분은 버린다. */
export function createRandomInt(nextUint32: () => number = secureUint32): RandomInt {
  return (max) => {
    if (!Number.isInteger(max) || max < 1 || max > UINT32_RANGE) {
      throw new RangeError(`뽑을 수 없는 범위: ${max}`);
    }
    const limit = UINT32_RANGE - (UINT32_RANGE % max);
    let value = nextUint32();
    while (value >= limit) value = nextUint32();
    return value % max;
  };
}

export function shuffle<T>(items: readonly T[], randomInt: RandomInt): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
