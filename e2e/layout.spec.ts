import { expect, test } from "@playwright/test";
import { advance, awaiting, begun, open, people, prepared, STATE_KEY } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const long = (letter: string) => letter.repeat(17);
const mixed: [string, number][] = [["커피 쿠폰", 8], ["텀블러", 5], ["무선 이어폰", 2], ["문화상품권", 6], ["영화 관람권", 2]];
const longNames = Array.from({ length: 12 }, (_, i) => `${long("김")}(${i % 10}${"가나다"[i % 3]}`.slice(0, 20));
const longPrizes = Array.from({ length: 23 }, (_, i): [string, number] => [`스타벅스 아메리카노 기프티콘 ${i + 1}번`, 1]);

const states = {
  "준비-빈상태": prepared([], []),
  "준비-50명": prepared(people(50), mixed),
  "준비-500명": prepared(people(500), mixed),
  "추첨-24칸": begun(people(50), mixed),
  "추첨-24칸-긴이름": begun(longNames, longPrizes),
  "추첨-6칸": begun(["김민수(영업)", "이서연", "박지훈", "최유진"], [["커피 쿠폰", 2], ["텀블러", 2], ["무선 이어폰", 1]]),
  "추첨-2칸": begun(["김민수", "이서연"], [["텀블러", 1]]),
  "추첨-500명": advance(begun(people(500), mixed), 14),
  "당첨": awaiting(advance(begun(people(20), mixed), 6), "prize"),
  "당첨-긴이름": awaiting(begun(longNames, longPrizes), "prize"),
  "꽝": awaiting(begun(people(20), mixed), "blank"),
  "꽝-긴이름": awaiting(begun(longNames, longPrizes), "blank"),
  "결과-50명": advance(begun(people(50), mixed), 5000),
};

for (const [width, height] of [[1920, 1080], [1366, 768], [1366, 620], [360, 740]] as const) {
  test(`${width}x${height}`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await open(page);
    for (const [name, state] of Object.entries(states)) {
      await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STATE_KEY, JSON.stringify(state)]);
      await page.reload();
      await expect(page.locator("main")).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`${width}-${name}.png`), fullPage: width === 360 });

      const found = await page.evaluate(() => {
        const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
        const clipped = [...document.querySelectorAll<HTMLElement>("button, .turn-name, .turn-next")]
          .filter((e) => e.offsetParent !== null && !e.closest(".roster, .ledger-list, .prize-list"))
          .filter((e) => {
            const box = e.getBoundingClientRect();
            return box.left < 0 || box.right > innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 1;
          })
          .map((e) => e.textContent);
        const wheel = document.querySelector(".wheel")?.getBoundingClientRect();
        const turn = document.querySelector(".turn")?.getBoundingClientRect();
        const sideBySide = wheel && turn && innerWidth > 860;
        const spilled = sideBySide ? turn.top < 0 || turn.bottom > innerHeight || turn.right > wheel.left : false;
        return { wide: scrollWidth > clientWidth, tall: scrollHeight > clientHeight, clipped, spilled };
      });
      const mayScroll = width === 360 || state.phase === "finished";
      expect.soft(found, name).toEqual({ wide: false, tall: mayScroll ? found.tall : false, clipped: [], spilled: false });
    }
  });
}
