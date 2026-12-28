import { describe, expect, it } from "vitest";
import { createState } from "./draw";
import { addNumberRange, addParticipants, clearParticipants, removeParticipant } from "./roster";

const labels = (state: { participants: { label: string }[] }) => state.participants.map((p) => p.label);

describe("addParticipants", () => {
  it("줄바꿈과 쉼표로 나누고 공백과 빈 줄을 정리한다", () => {
    const result = addParticipants(createState(), " 김민수 ,이서연\r\n\n  박지훈\n");
    expect(labels(result.state)).toEqual(["김민수", "이서연", "박지훈"]);
    expect(result.added).toBe(3);
    expect(result.errors).toEqual([]);
  });

  it("겹치는 값은 등록하지 않고 어떤 값인지 알린다", () => {
    const first = addParticipants(createState(), "김민수");
    const result = addParticipants(first.state, "김민수, 이서연, 이서연");
    expect(labels(result.state)).toEqual(["김민수", "이서연"]);
    expect(result.errors.join(" ")).toContain("김민수");
    expect(result.errors.join(" ")).toContain("이서연");
    expect(result.errors.join(" ")).toContain("소속");
  });

  it("자모가 분리된 이름도 같은 이름으로 본다", () => {
    const result = addParticipants(createState(), ["김민수", "김민수".normalize("NFD")].join("\n"));
    expect(labels(result.state)).toEqual(["김민수"]);
  });

  it("20자는 받고 21자는 거부한다", () => {
    const result = addParticipants(createState(), `${"가".repeat(20)}\n${"나".repeat(21)}`);
    expect(labels(result.state)).toEqual(["가".repeat(20)]);
    expect(result.errors).toHaveLength(1);
  });

  it("500명까지만 받는다", () => {
    const many = Array.from({ length: 501 }, (_, i) => `참가자${i}`).join("\n");
    const result = addParticipants(createState(), many);
    expect(result.state.participants).toHaveLength(500);
    expect(result.errors.join(" ")).toContain("500");
  });

  it.each(["900101-1234567", "9001011234567", "김민수 010-1234-5678", "01012345678", "010 1234 5678", "02-123-4567"])(
    "개인정보 형식(%s)은 거부하고 안내 문구에 값을 드러내지 않는다",
    (value) => {
      const result = addParticipants(createState(), value);
      expect(result.state.participants).toHaveLength(0);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).not.toMatch(/\d{4}/);
    },
  );

  it("추첨 중에는 명단을 바꾸지 않는다", () => {
    const state = { ...createState(), phase: "drawing" as const };
    expect(addParticipants(state, "김민수").state).toBe(state);
  });
});

describe("addNumberRange", () => {
  it("1~50이면 50명을 만든다", () => {
    const result = addNumberRange(createState(), 1, 50);
    expect(result.added).toBe(50);
    expect(labels(result.state)[49]).toBe("50");
  });

  it("이미 있는 번호는 건너뛰고 알린다", () => {
    const first = addNumberRange(createState(), 1, 3);
    const result = addNumberRange(first.state, 3, 5);
    expect(labels(result.state)).toEqual(["1", "2", "3", "4", "5"]);
    expect(result.errors.join(" ")).toContain("3");
  });

  it.each([
    [5, 1],
    [1.5, 3],
    [-1, 3],
    [Number.NaN, 3],
    [1, 99_999_999],
  ])("잘못된 범위(%s~%s)는 만들지 않는다", (from, to) => {
    const result = addNumberRange(createState(), from, to);
    expect(result.added).toBe(0);
    expect(result.errors).toHaveLength(1);
  });
});

describe("삭제", () => {
  it("한 명씩 지우거나 모두 지운다", () => {
    const { state } = addParticipants(createState(), "김민수, 이서연");
    expect(labels(removeParticipant(state, state.participants[0]!.id))).toEqual(["이서연"]);
    expect(clearParticipants(state).participants).toEqual([]);
  });

  it("지운 뒤 추가해도 id가 겹치지 않는다", () => {
    let { state } = addParticipants(createState(), "가, 나, 다");
    state = removeParticipant(state, state.participants[0]!.id);
    state = addParticipants(state, "라, 마").state;
    expect(new Set(state.participants.map((p) => p.id)).size).toBe(4);
  });
});
