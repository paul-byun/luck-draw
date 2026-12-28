type Child = Node | string | null | false;

type Options = {
  class?: string;
  attrs?: Record<string, string | number | boolean>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (event: HTMLElementEventMap[K]) => void }>;
};

/** 문자열은 항상 텍스트 노드가 된다. HTML로 해석하는 통로를 두지 않는다. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: Options = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (options.class) element.className = options.class;
  for (const [name, value] of Object.entries(options.attrs ?? {})) {
    if (value === true) element.setAttribute(name, "");
    else if (value !== false) element.setAttribute(name, String(value));
  }
  for (const [type, listener] of Object.entries(options.on ?? {})) {
    element.addEventListener(type, listener as EventListener);
  }
  element.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return element;
}

export function button(label: string, className: string, onClick: () => void, description?: string): HTMLButtonElement {
  return el(
    "button",
    { class: className, attrs: { type: "button", ...(description ? { "aria-label": description } : {}) }, on: { click: onClick } },
    label,
  );
}

export function setText(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** 번호로만 등록한 참가자는 "12번", 이름은 "김민수 님"으로 부른다. */
export function calledName(label: string): string {
  return /^\d+$/.test(label) ? `${label}번` : `${label} 님`;
}
