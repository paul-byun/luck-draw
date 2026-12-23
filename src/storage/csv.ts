import { losers, winners } from "../draw/draw";
import type { DrawState } from "../draw/types";

const BOM = "\ufeff";

/** 엑셀이 수식으로 읽는 값은 앞에 작은따옴표를 붙여 글자로 만든 다음 CSV 규칙에 맞게 감싼다. */
export function escapeCell(value: string): string {
  const text = /^[\s]*[=+\-@]/.test(value) || /^[\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(state: DrawState): string {
  const rows = [
    ["순서", "참가자", "경품", "수령"],
    ...winners(state).map((win) => [
      String(win.order),
      win.participant.label,
      win.prize.name,
      win.record.receivedAt ? "수령" : "미수령",
    ]),
    ...losers(state).map((participant) => ["", participant.label, "미당첨", ""]),
  ];
  return BOM + rows.map((row) => row.map(escapeCell).join(",")).join("\r\n") + "\r\n";
}
