import type { Controller, View } from "../controller";
import { currentParticipant, pendingPrize, winners } from "../draw/draw";
import type { DrawState } from "../draw/types";
import type { Wheel } from "../wheel/wheel";
import { askReset } from "./dialog";
import { button, calledName, el, setText } from "./dom";
import type { Sound } from "./sound";

/** 이보다 길면 차례 자리에서 네 줄을 넘기 쉽다. */
const LONG_TEXT = 18;

const BLANK_TEXT = "꽝. 다음 차례에 다시 돌립니다";

function resultText(state: DrawState): string {
  const participant = currentParticipant(state);
  if (!participant) return "";
  return `${calledName(participant.label)}, ${wonText(state) ?? BLANK_TEXT}`;
}

function wonText(state: DrawState): string | null {
  const prize = pendingPrize(state);
  return prize && `${prize.name} 당첨`;
}

export function receivedToggle(controller: Controller, round: number, label: string, received: boolean): HTMLLabelElement {
  const box = el("input", { attrs: { type: "checkbox", "aria-label": `${label} 수령` } });
  box.checked = received;
  box.dataset.round = String(round);
  box.addEventListener("change", () => {
    controller.toggleReceived(round);
    const record = controller.view().state.records.find((item) => item.round === round);
    box.checked = Boolean(record?.receivedAt);
  });
  return el("label", { class: "received" }, box, el("span", {}, "수령"));
}

export function createDrawingScreen(controller: Controller, wheel: Wheel, sound: Sound, announce: (text: string) => void) {
  let shownState: DrawState | null = null;
  let shownStage: View["stage"] | null = null;

  const caption = el("p", { class: "turn-caption" });
  const name = el("h1", { class: "turn-name" });
  const spinButton = button("돌리기", "button-sign", () => void controller.spin());
  const confirmButton = button("확인", "button-sign", () => controller.confirm());
  const skipButton = button("맨 뒤로 보내기", "button-board", () => controller.skipTurn());
  const next = el("p", { class: "turn-next" });

  const prizes = el("ul", { class: "ledger-list" });
  const prizeCount = el("span", { class: "count" });
  const queue = el("ol", { class: "ledger-list queue" });
  const queueCount = el("span", { class: "count" });
  const wins = el("ol", { class: "ledger-list wins" });
  const winCount = el("span", { class: "count" });
  const soundButton = button("", "button-text", () => {
    sound.toggle();
    drawSound();
  });
  const resetButton = button("초기화", "button-text", () => void reset());

  async function reset(): Promise<void> {
    const answer = await askReset();
    if (answer === "records") controller.resetRecords();
    if (answer === "all") controller.eraseAll();
  }

  function drawSound(): void {
    setText(soundButton, sound.enabled() ? "소리 끄기" : "소리 켜기");
  }

  function ledger(title: string, count: HTMLElement, list: HTMLElement, className: string): HTMLElement {
    const id = `ledger-${className}`;
    return el(
      "section",
      { class: `ledger-part ${className}`, attrs: { "aria-labelledby": id } },
      el("header", { class: "part-head" }, el("h2", { attrs: { id } }, title), count),
      list,
    );
  }

  const element = el(
    "main",
    { class: "drawing" },
    el(
      "div",
      { class: "board" },
      el("div", { class: "turn" }, caption, name, el("div", { class: "turn-actions" }, spinButton, confirmButton, skipButton), next),
      wheel.element,
    ),
    el(
      "aside",
      { class: "ledger", attrs: { "aria-label": "진행 상황" } },
      ledger("남은 경품", prizeCount, prizes, "part-prizes"),
      ledger("대기", queueCount, queue, "part-queue"),
      ledger("당첨", winCount, wins, "part-wins"),
      el("footer", { class: "ledger-tools" }, soundButton, resetButton),
    ),
  );

  function drawLedger(state: DrawState): void {
    if (state === shownState) return;
    const labels = new Map(state.participants.map((participant) => [participant.id, participant.label]));
    const left = state.prizes.reduce((sum, prize) => sum + prize.remaining, 0);
    setText(prizeCount, `${left}개`);
    prizes.replaceChildren(
      ...state.prizes.map((prize) =>
        el(
          "li",
          { class: prize.remaining === 0 ? "gone" : "" },
          el("span", { class: "prize-name" }, prize.name),
          el("span", { class: "prize-quantity" }, prize.remaining === 0 ? "소진" : `${prize.remaining}개`),
        ),
      ),
    );
    const waiting = state.queue.slice(1);
    setText(queueCount, `${waiting.length}명`);
    queue.replaceChildren(
      ...(waiting.length > 0
        ? waiting.map((id) => el("li", {}, labels.get(id) ?? ""))
        : [el("li", { class: "empty" }, "기다리는 사람이 없습니다")]),
    );
    const won = winners(state);
    setText(winCount, `${won.length}명`);
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.round : undefined;
    wins.replaceChildren(
      ...(won.length > 0
        ? won.toReversed().map((win) =>
            el(
              "li",
              {},
              el("span", { class: "win-order" }, String(win.order)),
              el("span", { class: "win-who" }, el("strong", {}, win.participant.label), el("span", {}, win.prize.name)),
              receivedToggle(controller, win.record.round, win.participant.label, win.record.receivedAt !== null),
            ),
          )
        : [el("li", { class: "empty" }, "아직 당첨자가 없습니다")]),
    );
    if (focused) wins.querySelector<HTMLInputElement>(`[data-round="${focused}"]`)?.focus();
  }

  function drawTurn({ state, stage }: View): void {
    const participant = currentParticipant(state);
    const following = state.participants.find((p) => p.id === state.queue[1]);
    const revealed = stage === "revealed";
    const label = participant ? calledName(participant.label) : "";
    const blank = revealed && pendingPrize(state) === null;

    element.dataset.stage = stage;
    element.dataset.result = !revealed ? "none" : blank ? "blank" : "win";
    setText(caption, blank ? label : revealed ? "결과" : `${state.records.length + 1}번째 회전`);
    setText(name, blank ? BLANK_TEXT : revealed ? resultText(state) : label);
    name.classList.toggle("long", name.textContent.length > LONG_TEXT);
    setText(next, following ? `다음은 ${calledName(following.label)}` : "마지막 한 명입니다");

    spinButton.hidden = revealed;
    spinButton.disabled = stage === "spinning";
    setText(spinButton, stage === "spinning" ? "도는 중" : "돌리기");
    confirmButton.hidden = !revealed;
    skipButton.hidden = stage !== "ready" || state.queue.length < 2;
    resetButton.disabled = stage === "spinning";
  }

  return {
    element,
    update(view: View): void {
      const { state, stage } = view;
      const stageChanged = stage !== shownStage;
      const turnChanged = state.queue !== shownState?.queue;
      wheel.show(state.slots, state.prizes, state.pending && stage === "revealed" ? state.pending.slotIndex : 0);
      drawLedger(state);
      drawTurn(view);
      drawSound();
      shownState = state;
      shownStage = stage;

      if (stage === "revealed" && stageChanged) {
        announce(resultText(state));
        confirmButton.focus();
        if (pendingPrize(state)) sound.win();
        else sound.blank();
      } else if (stage === "ready" && (stageChanged || turnChanged)) {
        announce(`${name.textContent} 차례입니다`);
        spinButton.focus();
      }
    },
    enter(): void {
      shownState = null;
      shownStage = null;
      wheel.forget();
    },
  };
}
