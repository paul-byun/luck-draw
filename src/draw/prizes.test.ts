import { describe, expect, it } from "vitest";
import { createState } from "./draw";
import { addPrize, mergePrize, removePrize, totalQuantity, updatePrize } from "./prizes";

describe("경품", () => {
  it("이름과 수량을 등록한다", () => {
    const { state, error } = addPrize(createState(), " 텀블러 ", 2);
    expect(error).toBeNull();
    expect(state.prizes[0]).toMatchObject({ name: "텀블러", total: 2, remaining: 2 });
  });

  it.each([0, -1, 1.5, Number.NaN])("수량 %s은 거부한다", (quantity) => {
    const result = addPrize(createState(), "텀블러", quantity);
    expect(result.error).not.toBeNull();
    expect(result.state.prizes).toHaveLength(0);
  });

  it("이름이 비었거나 20자를 넘으면 거부한다", () => {
    expect(addPrize(createState(), "  ", 1).error).not.toBeNull();
    expect(addPrize(createState(), "가".repeat(21), 1).error).not.toBeNull();
    expect(addPrize(createState(), "가".repeat(20), 1).error).toBeNull();
  });

  it("합계 23개는 받고, 넘으면 현재 합계와 상한을 알린다", () => {
    const { state } = addPrize(createState(), "쿠폰", 20);
    expect(addPrize(state, "텀블러", 3).error).toBeNull();
    const over = addPrize(state, "텀블러", 4);
    expect(over.state).toBe(state);
    expect(over.error).toContain("20");
    expect(over.error).toContain("23");
  });

  it("수정하거나 합쳐서 23개를 넘는 것도 막는다", () => {
    let { state } = addPrize(createState(), "쿠폰", 20);
    state = addPrize(state, "텀블러", 3).state;
    expect(updatePrize(state, state.prizes[1]!.id, "텀블러", 4).error).not.toBeNull();
    expect(mergePrize(state, "쿠폰", 1).error).not.toBeNull();
    expect(updatePrize(state, state.prizes[0]!.id, "쿠폰", 19).error).toBeNull();
  });

  it("같은 이름이면 등록하지 않고 합칠 경품을 알려준다", () => {
    const { state } = addPrize(createState(), "쿠폰", 2);
    const result = addPrize(state, "쿠폰", 3);
    expect(result.duplicateId).toBe(state.prizes[0]!.id);
    expect(result.state).toBe(state);
    const merged = mergePrize(state, "쿠폰", 3);
    expect(merged.state.prizes).toHaveLength(1);
    expect(merged.state.prizes[0]).toMatchObject({ total: 5, remaining: 5 });
  });

  it("다른 경품과 같은 이름으로는 바꿀 수 없다", () => {
    let { state } = addPrize(createState(), "쿠폰", 1);
    state = addPrize(state, "텀블러", 1).state;
    expect(updatePrize(state, state.prizes[1]!.id, "쿠폰", 1).error).not.toBeNull();
  });

  it("삭제하면 합계가 줄어든다", () => {
    const { state } = addPrize(createState(), "쿠폰", 2);
    expect(totalQuantity(removePrize(state, state.prizes[0]!.id))).toBe(0);
  });
});
