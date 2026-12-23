import type { Controller, View } from "../controller";
import { startBlocker } from "../draw/draw";
import { addPrize, MAX_PRIZE_TOTAL, mergePrize, removePrize, totalQuantity, updatePrize } from "../draw/prizes";
import { addNumberRange, addParticipants, clearParticipants, removeParticipant, type InputResult } from "../draw/roster";
import type { DrawState, Prize } from "../draw/types";
import { ask } from "./dialog";
import { button, el, setText } from "./dom";

function field(label: string, input: HTMLElement, className = ""): HTMLLabelElement {
  return el("label", { class: `field ${className}` }, el("span", { class: "field-label" }, label), input);
}

const numberInput = (attrs: Record<string, string | number> = {}) =>
  el("input", { class: "input", attrs: { type: "number", inputmode: "numeric", min: 0, step: 1, ...attrs } });

/** 빈 칸이 0으로 바뀌지 않게 한다. */
const numberValue = (input: HTMLInputElement) => (input.value.trim() === "" ? Number.NaN : Number(input.value));

function form(className: string, onSubmit: () => void, ...children: Node[]): HTMLFormElement {
  return el(
    "form",
    { class: className, attrs: { novalidate: true }, on: { submit: (event) => { event.preventDefault(); onSubmit(); } } },
    ...children,
  );
}

const submit = (label: string) => el("button", { class: "button", attrs: { type: "submit" } }, label);
const errorLine = () => el("p", { class: "error", attrs: { role: "alert" } });

export function createSetupScreen(controller: Controller) {
  const state = () => controller.view().state;
  let shownParticipants: DrawState["participants"] | null = null;
  let shownPrizes: DrawState["prizes"] | null = null;
  let editing: string | null = null;

  const names = el("textarea", {
    class: "input names",
    attrs: { rows: 4, spellcheck: "false", autocomplete: "off" },
  });
  const from = numberInput();
  const to = numberInput();
  const rosterError = errorLine();
  const roster = el("ul", { class: "roster" });
  const rosterCount = el("span", { class: "count" });
  const clearAll = button("전체 삭제", "button-text", () => void removeEveryone());

  function report(result: InputResult): boolean {
    const saved = result.added === 0 || controller.edit(result.state);
    setText(rosterError, saved ? result.errors.join(". ") : "");
    return saved;
  }

  function addNames(): void {
    const result = addParticipants(state(), names.value);
    if (report(result)) names.value = result.rejected.join("\n");
    names.focus();
  }

  function addNumbers(): void {
    const result = addNumberRange(state(), numberValue(from), numberValue(to));
    if (report(result) && result.added > 0) {
      from.value = "";
      to.value = "";
    }
    from.focus();
  }

  async function removeEveryone(): Promise<void> {
    const count = state().participants.length;
    const answer = await ask("명단을 모두 지울까요?", `참가자 ${count}명을 지웁니다.`, [
      { value: "clear", label: "모두 지우기", tone: "danger" },
    ]);
    if (answer) {
      controller.edit(clearParticipants(state()));
      setText(rosterError, "");
      names.focus();
    }
  }

  function drawRoster({ participants }: DrawState): void {
    if (participants === shownParticipants) return;
    shownParticipants = participants;
    setText(rosterCount, `${participants.length}명`);
    clearAll.hidden = participants.length === 0;
    roster.replaceChildren(
      ...participants.map((participant, index) =>
        el(
          "li",
          {},
          el("span", { class: "roster-name" }, participant.label),
          button("삭제", "button-row", () => {
            controller.edit(removeParticipant(state(), participant.id));
            const buttons = roster.querySelectorAll("button");
            (buttons[Math.min(index, buttons.length - 1)] ?? names).focus();
          }, `${participant.label} 삭제`),
        ),
      ),
    );
    if (participants.length === 0) roster.append(el("li", { class: "empty" }, "이름이나 번호를 넣으면 여기에 나옵니다"));
  }

  const prizeName = el("input", { class: "input", attrs: { type: "text", autocomplete: "off" } });
  const prizeQuantity = numberInput({ min: 1, value: 1 });
  const prizeError = errorLine();
  const prizeList = el("ul", { class: "prize-list" });
  const prizeCount = el("span", { class: "count" });

  async function addOne(): Promise<void> {
    const name = prizeName.value;
    const quantity = numberValue(prizeQuantity);
    let result = addPrize(state(), name, quantity);
    if (result.duplicateId) {
      const existing = result.state.prizes.find((prize) => prize.id === result.duplicateId)!;
      setText(prizeError, "");
      const answer = await ask(
        "수량을 합칠까요?",
        `같은 이름의 경품이 이미 ${existing.total}개 있습니다: ${existing.name}. 합치면 ${existing.total + quantity}개가 됩니다.`,
        [{ value: "merge", label: "합치기", tone: "main" }],
      );
      if (!answer) return prizeName.focus();
      result = mergePrize(state(), name, quantity);
    }
    setText(prizeError, result.error ?? "");
    if (!result.error && controller.edit(result.state)) {
      prizeName.value = "";
      prizeQuantity.value = "1";
    }
    prizeName.focus();
  }

  function redrawPrizes(): void {
    shownPrizes = null;
    drawPrizes(state());
  }

  function editRow(prize: Prize): HTMLLIElement {
    const name = el("input", { class: "input", attrs: { type: "text", autocomplete: "off", "aria-label": "경품 이름" } });
    name.value = prize.name;
    const quantity = numberInput({ min: 1, "aria-label": "수량" });
    quantity.value = String(prize.total);
    const close = () => {
      editing = null;
      setText(prizeError, "");
      redrawPrizes();
      prizeList.querySelector<HTMLButtonElement>(`[data-edit="${prize.id}"]`)?.focus();
    };
    const save = () => {
      const result = updatePrize(state(), prize.id, name.value, numberValue(quantity));
      if (result.error) return setText(prizeError, result.error);
      if (controller.edit(result.state)) close();
    };
    const row = form("prize-edit", save, name, quantity, submit("저장"), button("취소", "button", close));
    row.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
    return el("li", {}, row);
  }

  function prizeRow(prize: Prize, index: number): HTMLLIElement {
    const edit = button("수정", "button-row", () => {
      editing = prize.id;
      redrawPrizes();
      prizeList.querySelector("input")?.focus();
    }, `${prize.name} 수정`);
    edit.dataset.edit = prize.id;
    const remove = button("삭제", "button-row", () => {
      controller.edit(removePrize(state(), prize.id));
      setText(prizeError, "");
      const rows = prizeList.querySelectorAll<HTMLButtonElement>("[data-edit]");
      (rows[Math.min(index, rows.length - 1)] ?? prizeName).focus();
    }, `${prize.name} 삭제`);
    return el(
      "li",
      {},
      el("span", { class: "prize-name" }, prize.name),
      el("span", { class: "prize-quantity" }, `${prize.total}개`),
      edit,
      remove,
    );
  }

  function drawPrizes(current: DrawState): void {
    if (current.prizes === shownPrizes) return;
    shownPrizes = current.prizes;
    setText(prizeCount, `${totalQuantity(current)} / ${MAX_PRIZE_TOTAL}개`);
    prizeList.replaceChildren(
      ...current.prizes.map((prize, index) => (prize.id === editing ? editRow(prize) : prizeRow(prize, index))),
      el(
        "li",
        { class: "blank-row" },
        el("span", { class: "prize-name" }, "꽝"),
        el("span", { class: "prize-quantity" }, "1칸"),
        el("span", { class: "blank-note" }, "항상 들어갑니다"),
      ),
    );
  }

  const summary = el("p", { class: "summary" });
  const hint = el("p", { class: "start-hint", attrs: { id: "start-hint" } });
  const startButton = button("추첨 시작", "button-sign", () => controller.start());
  startButton.setAttribute("aria-describedby", "start-hint");

  function startHint(current: DrawState): string {
    const blocker = startBlocker(current);
    if (blocker) return blocker;
    const spare = totalQuantity(current) - current.participants.length;
    return spare > 0 ? `경품이 참가자보다 많아 ${spare}개가 남습니다` : "시작하면 순서를 섞고 명단과 경품을 잠급니다";
  }

  const element = el(
    "main",
    { class: "setup" },
    el(
      "div",
      { class: "setup-sheet" },
      el(
        "section",
        { class: "setup-part", attrs: { "aria-labelledby": "roster-title" } },
        el("header", { class: "part-head" }, el("h1", { attrs: { id: "roster-title" } }, "참가자"), rosterCount, clearAll),
        form("names-form", addNames, field("이름 (여러 명은 줄바꿈이나 쉼표로 구분)", names), submit("명단에 넣기")),
        form("range-form", addNumbers, field("시작 번호", from), field("끝 번호", to), submit("번호 만들기")),
        rosterError,
        roster,
      ),
      el(
        "section",
        { class: "setup-part", attrs: { "aria-labelledby": "prize-title" } },
        el("header", { class: "part-head" }, el("h1", { attrs: { id: "prize-title" } }, "경품"), prizeCount),
        form("prize-form", () => void addOne(), field("경품 이름", prizeName), field("수량", prizeQuantity), submit("경품 넣기")),
        prizeError,
        prizeList,
      ),
    ),
    el("footer", { class: "start-bar" }, el("div", {}, summary, hint), startButton),
  );

  return {
    element,
    update({ state: current }: View): void {
      drawRoster(current);
      drawPrizes(current);
      setText(summary, `참가자 ${current.participants.length}명, 경품 ${totalQuantity(current)}개`);
      setText(hint, startHint(current));
      startButton.disabled = startBlocker(current) !== null;
    },
    enter: () => names.focus(),
  };
}
