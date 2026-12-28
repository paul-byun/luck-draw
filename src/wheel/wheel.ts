import type { Prize, Slot } from "../draw/types";
import { fitLabel, restRotation, slotAtPointer, slotTones, targetRotation, WHEEL_TEXT } from "./geometry";

const SVG = "http://www.w3.org/2000/svg";
const RADIUS = 490;
const SPIN = { duration: 5000, easing: "cubic-bezier(0.12, 0.62, 0.12, 1)" };
const FLIP = { duration: 240, easing: "ease-in" };

function svg(tag: string, attributes: Record<string, string | number>, ...children: Node[]): SVGElement {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function sector(index: number, count: number): string {
  const point = (step: number) => {
    const angle = (step / count) * 2 * Math.PI;
    return `${(Math.sin(angle) * RADIUS).toFixed(2)} ${(-Math.cos(angle) * RADIUS).toFixed(2)}`;
  };
  return `M0 0L${point(index)}A${RADIUS} ${RADIUS} 0 ${count < 2 ? 1 : 0} 1 ${point(index + 1)}Z`;
}

function slotText(name: string, index: number, count: number, tone: string): SVGElement {
  const { lines, size, direction } = fitLabel(name, count);
  const middle = (index + 0.5) * (360 / count);
  const placement =
    direction === "radial"
      ? `rotate(${middle}) translate(0 ${-WHEEL_TEXT.outer}) rotate(90)`
      : `rotate(${middle}) translate(0 ${-WHEEL_TEXT.center})`;
  const text = svg("text", {
    class: `slot-text on-${tone}`,
    transform: placement,
    "font-size": size.toFixed(2),
    "text-anchor": direction === "radial" ? "start" : "middle",
  });
  lines.forEach((line, i) => {
    const offset = (i - (lines.length - 1) / 2) * WHEEL_TEXT.leading * size + size * 0.35;
    const row = svg("tspan", { x: 0, y: offset.toFixed(2) });
    row.textContent = line;
    text.append(row);
  });
  return text;
}

function blankPattern(): SVGElement {
  return svg(
    "defs",
    {},
    svg(
      "pattern",
      { id: "blank-stripes", width: 44, height: 44, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
      svg("rect", { class: "blank-ground", width: 44, height: 44 }),
      svg("rect", { class: "blank-stripe", width: 16, height: 44 }),
    ),
  );
}

export function createWheel() {
  const face = document.createElementNS(SVG, "svg");
  face.setAttribute("viewBox", "-500 -500 1000 1000");
  face.setAttribute("class", "wheel-face");
  const plate = document.createElement("div");
  plate.className = "wheel-plate";
  plate.append(face);
  const pointer = svg("svg", { class: "wheel-pointer", viewBox: "0 0 60 72" }, svg("path", { d: "M4 3H56L30 68Z" }));
  const element = document.createElement("div");
  element.className = "wheel";
  element.setAttribute("aria-hidden", "true");
  element.append(plate, pointer);

  let shown: readonly Slot[] | null = null;
  let count = 1;
  let rotation = 0;
  let finishFlip: (() => void) | null = null;

  function turnTo(degrees: number): void {
    rotation = degrees;
    face.style.transform = `rotate(${degrees}deg)`;
  }

  function paint(slots: readonly Slot[], prizes: readonly Prize[], restingSlot: number): void {
    const names = new Map(prizes.map((prize) => [prize.id, prize.name]));
    const tones = slotTones(slots);
    const sectors = slots.map((_, i) =>
      svg("path", {
        class: `slot slot-${tones[i]}`,
        d: sector(i, slots.length),
        "data-slot": i,
        ...(tones[i] === "blank" ? { fill: "url(#blank-stripes)" } : {}),
      }),
    );
    const labels = slots.map((slot, i) =>
      slotText(slot.kind === "blank" ? "꽝" : (names.get(slot.prizeId) ?? ""), i, slots.length, tones[i]!),
    );
    face.replaceChildren(
      blankPattern(),
      ...sectors,
      ...labels,
      svg("circle", { class: "wheel-rim", r: RADIUS }),
      svg("circle", { class: "wheel-hub", r: 46 }),
    );
    count = slots.length;
    turnTo(restRotation(restingSlot, count));
  }

  /** 접히는 동안에는 이전 배치가, 펴지는 동안에는 새 배치가 보인다. */
  function flip(change: () => void): void {
    const folding = plate.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], FLIP);
    finishFlip = () => {
      finishFlip = null;
      folding.cancel();
      change();
    };
    folding.onfinish = () => {
      finishFlip?.();
      plate.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { ...FLIP, easing: "ease-out" });
    };
  }

  return {
    element,

    show(slots: readonly Slot[], prizes: readonly Prize[], restingSlot: number): void {
      if (slots === shown) return;
      const rearranging = shown !== null && element.isConnected && !reducedMotion();
      shown = slots;
      finishFlip?.();
      if (rearranging) flip(() => paint(slots, prizes, restingSlot));
      else paint(slots, prizes, restingSlot);
    },

    forget(): void {
      shown = null;
    },

    async spinTo(slotIndex: number, unit: number, onSlotPassed: () => void): Promise<void> {
      finishFlip?.();
      const from = rotation;
      const to = targetRotation(slotIndex, count, from, unit);
      if (reducedMotion()) {
        turnTo(to);
        return;
      }
      const animation = face.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], {
        ...SPIN,
        fill: "forwards",
      });
      let passing = slotAtPointer(from, count);
      const watch = () => {
        if (animation.playState !== "running") return;
        const progress = animation.effect?.getComputedTiming().progress ?? 1;
        const current = slotAtPointer(from + (to - from) * progress, count);
        if (current !== passing) onSlotPassed();
        passing = current;
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
      await animation.finished;
      turnTo(to);
      animation.cancel();
    },
  };
}

export type Wheel = ReturnType<typeof createWheel>;
