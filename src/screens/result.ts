import type { Controller, View } from "../controller";
import { losers, winners } from "../draw/draw";
import { toCsv } from "../storage/csv";
import { askReset } from "./dialog";
import { button, el, setText } from "./dom";
import { receivedToggle } from "./drawing";

function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = el("a", { attrs: { href: url, download: fileName } });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function localDate(): string {
  const today = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

export function createResultScreen(controller: Controller) {
  const heading = el("h1", { attrs: { tabindex: -1 } }, "추첨 결과");
  const outcome = el("p", { class: "summary" });
  const rows = el("tbody");
  const loserCount = el("span", { class: "count" });
  const loserList = el("ul", { class: "name-list" });
  const leftCount = el("span", { class: "count" });
  const leftList = el("ul", { class: "ledger-list" });

  async function startOver(): Promise<void> {
    const answer = await askReset();
    if (answer === "records") controller.resetRecords();
    if (answer === "all") controller.eraseAll();
  }

  const element = el(
    "main",
    { class: "result" },
    el(
      "header",
      { class: "result-head" },
      el("div", {}, heading, outcome),
      el(
        "div",
        { class: "result-actions" },
        button("CSV로 저장", "button-board", () => download(toCsv(controller.view().state), `럭키드로우-${localDate()}.csv`)),
        button("새 추첨", "button-board", () => void startOver()),
      ),
    ),
    el(
      "div",
      { class: "result-sheet" },
      el(
        "section",
        { class: "result-wins", attrs: { "aria-label": "당첨자" } },
        el(
          "table",
          {},
          el(
            "thead",
            {},
            el("tr", {}, ...["순서", "당첨자", "경품", "수령"].map((title) => el("th", { attrs: { scope: "col" } }, title))),
          ),
          rows,
        ),
      ),
      el(
        "div",
        { class: "result-rest" },
        el("section", {}, el("header", { class: "part-head" }, el("h2", {}, "남은 경품"), leftCount), leftList),
        el("section", {}, el("header", { class: "part-head" }, el("h2", {}, "미당첨"), loserCount), loserList),
      ),
    ),
  );

  return {
    element,
    update({ state }: View): void {
      const won = winners(state);
      const lost = losers(state);
      const left = state.prizes.filter((prize) => prize.remaining > 0);
      const received = won.filter((win) => win.record.receivedAt).length;
      const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.round : undefined;

      setText(outcome, `당첨 ${won.length}명 중 ${received}명 수령`);
      rows.replaceChildren(
        ...won.map((win) =>
          el(
            "tr",
            {},
            el("td", {}, String(win.order)),
            el("th", { attrs: { scope: "row" } }, win.participant.label),
            el("td", {}, win.prize.name),
            el("td", {}, receivedToggle(controller, win.record.round, win.participant.label, win.record.receivedAt !== null)),
          ),
        ),
      );
      if (focused) rows.querySelector<HTMLInputElement>(`[data-round="${focused}"]`)?.focus();

      setText(leftCount, `${left.reduce((sum, prize) => sum + prize.remaining, 0)}개`);
      leftList.replaceChildren(
        ...(left.length > 0
          ? left.map((prize) =>
              el(
                "li",
                {},
                el("span", { class: "prize-name" }, prize.name),
                el("span", { class: "prize-quantity" }, `${prize.remaining}개`),
              ),
            )
          : [el("li", { class: "empty" }, "모두 나갔습니다")]),
      );
      setText(loserCount, `${lost.length}명`);
      loserList.replaceChildren(
        ...(lost.length > 0
          ? lost.map((participant) => el("li", {}, participant.label))
          : [el("li", { class: "empty" }, "모두 당첨됐습니다")]),
      );
    },
    enter: () => heading.focus(),
  };
}
