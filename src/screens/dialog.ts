import { button, el } from "./dom";

type Choice<T extends string> = { value: T; label: string; tone?: "danger" | "main" };

/** 닫거나 Esc를 누르면 null을 돌려준다. */
export function ask<T extends string>(title: string, message: string, choices: Choice<T>[], cancel = "취소"): Promise<T | null> {
  return new Promise((resolve) => {
    const opener = document.activeElement;
    let answer: T | null = null;
    const heading = el("h2", { class: "dialog-title", attrs: { id: "dialog-title" } }, title);
    const body = el("p", { attrs: { id: "dialog-message" } }, message);
    const dialog = el(
      "dialog",
      { class: "dialog", attrs: { "aria-labelledby": "dialog-title", "aria-describedby": "dialog-message" } },
      heading,
      body,
      el(
        "div",
        { class: "dialog-actions" },
        ...choices.map((choice) =>
          button(choice.label, `button ${choice.tone ? `button-${choice.tone}` : ""}`, () => {
            answer = choice.value;
            dialog.close();
          }),
        ),
        button(cancel, "button", () => dialog.close()),
      ),
    );
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("button:last-of-type")?.focus();
  });
}

export function askReset() {
  return ask(
    "추첨을 초기화할까요?",
    "지운 기록은 되돌릴 수 없습니다. 필요하면 먼저 CSV로 저장해 주세요.",
    [
      { value: "records", label: "추첨 기록만 지우기" },
      { value: "all", label: "명단과 경품까지 전부 지우기", tone: "danger" },
    ],
  );
}
