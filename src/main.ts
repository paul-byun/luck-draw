import "./styles/tokens.css";
import "./styles/fonts.css";
import "./styles/base.css";
import "./styles/setup.css";
import "./styles/drawing.css";
import "./styles/result.css";
import { createController, type View } from "./controller";
import { createRandomInt } from "./draw/random";
import { ask } from "./screens/dialog";
import { button, el, setText } from "./screens/dom";
import { createDrawingScreen } from "./screens/drawing";
import { createResultScreen } from "./screens/result";
import { createSetupScreen } from "./screens/setup";
import { createSound } from "./screens/sound";
import { createStateStore, STATE_KEY } from "./storage/state-store";
import { createWheel } from "./wheel/wheel";

const STOP_STEPS = 1_000_000;

const root = document.querySelector<HTMLDivElement>("#app")!;
const announcer = document.querySelector<HTMLParagraphElement>("#announcer")!;
const randomInt = createRandomInt();
const sound = createSound();
const wheel = createWheel();

const controller = createController({
  store: createStateStore(),
  randomInt,
  now: () => new Date().toISOString(),
  spin: (slotIndex) => wheel.spinTo(slotIndex, randomInt(STOP_STEPS) / STOP_STEPS, sound.tick),
});

const screens = {
  setup: createSetupScreen(controller),
  drawing: createDrawingScreen(controller, wheel, sound, (text) => setText(announcer, text)),
  finished: createResultScreen(controller),
};

const noticeText = el("p");
const notice = el(
  "div",
  { class: "notice", attrs: { role: "alert" } },
  noticeText,
  button("닫기", "button-notice", () => { notice.hidden = true; }),
);
notice.hidden = true;

let shownPhase: View["state"]["phase"] | null = null;

function render(view: View): void {
  notice.hidden = view.notice === null;
  setText(noticeText, view.notice ?? "");
  const { phase } = view.state;
  const screen = screens[phase];
  const entering = phase !== shownPhase;
  if (entering) {
    shownPhase = phase;
    root.replaceChildren(notice, screen.element);
    if (phase === "finished") setText(announcer, "추첨이 끝났습니다");
    screen.enter();
  }
  screen.update(view);
}

let askingAboutBroken = false;

async function handleBroken(): Promise<void> {
  if (askingAboutBroken) return;
  askingAboutBroken = true;
  while (controller.view().broken) {
    const answer = await ask(
      "저장된 추첨 기록을 읽을 수 없습니다",
      "기록이 손상돼 이어서 진행할 수 없습니다. 지우고 처음부터 시작해 주세요.",
      [{ value: "erase", label: "지우고 새로 시작", tone: "danger" }],
      "다시 확인",
    );
    // 묻는 사이 다른 탭에서 새로 시작했다면 그 기록을 지우지 않는다
    if (answer && controller.view().broken) {
      controller.eraseAll();
      break;
    }
    controller.syncFromStorage();
  }
  askingAboutBroken = false;
}

/** 스페이스바는 아무 데도 초점이 없을 때만 직접 처리한다. 버튼에 초점이 있으면 브라우저가 그 버튼을 누른다. */
document.addEventListener("keydown", (event) => {
  if (event.code !== "Space") return;
  const target = document.activeElement;
  const onPage = target === null || target === document.body;
  if (event.repeat && (onPage || target instanceof HTMLButtonElement)) return event.preventDefault();
  if (!onPage || controller.view().state.phase !== "drawing" || document.querySelector("dialog[open]")) return;
  event.preventDefault();
  void controller.spin();
});

window.addEventListener("storage", (event) => {
  if (event.key !== null && event.key !== STATE_KEY) return;
  controller.syncFromStorage();
  void handleBroken();
});

/** 진행 도중 인터넷이 끊겨도 글자가 바뀌지 않도록 화면에 안 쓰인 글꼴까지 미리 받는다. */
await Promise.allSettled([...document.fonts].map((font) => font.load()));

controller.subscribe(render);
render(controller.view());
void handleBroken();
