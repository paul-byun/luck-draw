const SOUND_KEY = "luck-draw:sound";

function readPreference(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
}

/** 음원 파일 없이 짧은 음을 합성한다. */
export function createSound() {
  let enabled = readPreference();
  let context: AudioContext | null = null;

  function play(frequency: number, delay: number, length: number, volume: number, type: OscillatorType): void {
    context ??= new AudioContext();
    void context.resume();
    const start = context.currentTime + delay;
    const oscillator = new OscillatorNode(context, { type, frequency });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  }

  /** 소리를 낼 수 없는 환경에서도 추첨은 계속돼야 한다. */
  function note(...sound: Parameters<typeof play>): void {
    if (!enabled) return;
    try {
      play(...sound);
    } catch {
      context = null;
    }
  }

  return {
    enabled: () => enabled,
    toggle(): void {
      enabled = !enabled;
      try {
        localStorage.setItem(SOUND_KEY, enabled ? "on" : "off");
      } catch {
        // 저장하지 못해도 지금 화면에서는 바뀐 설정으로 동작한다
      }
    },
    tick: () => note(900, 0, 0.04, 0.12, "square"),
    win: () => [523, 659, 784, 1047].forEach((frequency, i) => note(frequency, i * 0.12, 0.4, 0.2, "triangle")),
    blank: () => [220, 165].forEach((frequency, i) => note(frequency, i * 0.18, 0.35, 0.2, "triangle")),
  };
}

export type Sound = ReturnType<typeof createSound>;
