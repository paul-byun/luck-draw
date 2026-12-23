import { describe, expect, it } from "vitest";
import { confirm, createState, draw, start } from "../draw/draw";
import { addPrize } from "../draw/prizes";
import { createRandomInt } from "../draw/random";
import { addParticipants } from "../draw/roster";
import { escapeCell, toCsv } from "./csv";

describe("escapeCell", () => {
  it.each([
    ["=1+1", "'=1+1"],
    ["+1", "'+1"],
    ["-1", "'-1"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["\t=1", "'\t=1"],
    ['=HYPERLINK("x")', '"\'=HYPERLINK(""x"")"'],
    ['가 "나"', '"가 ""나"""'],
    ["a,b", '"a,b"'],
    ["김민수", "김민수"],
  ])("%s → %s", (input, output) => {
    expect(escapeCell(input)).toBe(output);
  });
});

describe("toCsv", () => {
  it("BOM으로 시작하고 당첨자와 미당첨자를 모두 담는다", () => {
    const randomInt = createRandomInt();
    let state = addParticipants(createState(), "=cmd, 이서연").state;
    state = start(addPrize(state, "텀블러", 1).state, randomInt);
    while (state.phase === "drawing") state = confirm(draw(state, randomInt), randomInt, () => "2026-12-23T00:00:00.000Z");
    const csv = toCsv(state);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe("순서,참가자,경품,수령");
    expect(lines).toHaveLength(3);
    expect(csv).toContain("'=cmd");
    expect(csv).toContain("미당첨");
  });
});
