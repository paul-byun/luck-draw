import { expect, test } from "@playwright/test";
import { advance, awaiting, begun, open, people, saved, slotUnderPointer } from "./helpers";

const problems: string[] = [];
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  page.on("pageerror", (error) => problems.push(error.message));
});
test.afterEach(() => { expect(problems).toEqual([]); });

const spin = "돌리기";
const ok = "확인";

test.describe("실제 회전", () => {
  for (const [name, prizes] of [["8칸", 7], ["24칸", 23], ["2칸", 1]] as const) {
    test(`${name}: 4~6초 돌고, 포인터 아래의 칸이 저장된 결과와 같다`, async ({ page }) => {
      await open(page, begun(people(30), [["쿠폰", prizes]]));
      const began = Date.now();
      await page.getByRole("button", { name: spin }).click();
      await expect(page.getByRole("button", { name: "도는 중" })).toBeDisabled();
      const { pending } = await saved(page);
      expect(pending).not.toBeNull();
      await expect(page.locator("#announcer")).not.toContainText(/당첨|꽝/);
      await expect(page.locator(".turn-name")).not.toContainText(/당첨|꽝/);
      await expect(page.getByRole("button", { name: "초기화" })).toBeDisabled();
      await expect(page.getByRole("button", { name: ok })).toBeVisible({ timeout: 9000 });
      const elapsed = Date.now() - began;
      expect(elapsed).toBeGreaterThan(4000);
      expect(elapsed).toBeLessThan(7500);
      expect(await slotUnderPointer(page)).toBe(pending!.slotIndex);
      await expect(page.locator("#announcer")).toContainText(/당첨|꽝/);
    });
  }

  test("도는 중에 새로고침해도 결과가 그대로다", async ({ page }) => {
    await open(page, begun(people(5), [["쿠폰", 5]]));
    await page.getByRole("button", { name: spin }).click();
    await page.waitForTimeout(800);
    const before = await saved(page);
    await page.reload();
    await expect(page.getByRole("button", { name: ok })).toBeVisible();
    expect((await saved(page)).pending).toEqual(before.pending);
    expect(await slotUnderPointer(page)).toBe(before.pending!.slotIndex);
  });
});

test.describe("움직임을 줄인 상태", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("칸에 적힌 글자와 발표한 결과가 같다", async ({ page }) => {
    const names = ["커피", "우산", "컵", "양말", "공책"];
    await open(page, awaiting(begun(people(5), names.map((name) => [name, 1])), "prize"));
    const written = await page.evaluate(() => {
      const box = document.querySelector(".wheel-pointer")!.getBoundingClientRect();
      const wheel = document.querySelector(".wheel")!.getBoundingClientRect();
      for (let y = box.bottom; y < wheel.top + wheel.height / 2; y += 2) {
        const text = document.elementsFromPoint(box.left + box.width / 2, y).find((e) => e.closest("text"));
        if (text) return text.closest("text")!.textContent;
      }
      return null;
    });
    expect(names).toContain(written);
    await expect(page.locator(".turn-name")).toContainText(`${written} 당첨`);
  });

  test("확인을 연달아 눌러도 한 번만 기록한다", async ({ page }) => {
    await open(page, awaiting(begun(people(5), [["쿠폰", 5]]), "prize"));
    await page.getByRole("button", { name: ok }).evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
      button.click();
    });
    const state = await saved(page);
    expect(state.records).toHaveLength(1);
    expect(state.slots).toHaveLength(5);
  });

  test("키보드만으로 끝까지 진행하고 수령을 표시한다", async ({ page }) => {
    await open(page);
    await page.keyboard.type("가, 나, 다");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator(".roster li")).toHaveCount(3);
    await page.getByLabel("경품 이름").focus();
    await page.keyboard.type("커피 쿠폰");
    await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.locator(".prize-list")).toContainText("2개");
    await page.getByRole("button", { name: "추첨 시작" }).focus();
    await page.keyboard.press("Enter");
    for (let i = 0; i < 400 && (await page.locator(".drawing").count()) > 0; i++) await page.keyboard.press("Space");
    await expect(page.getByRole("heading", { name: "추첨 결과" })).toBeVisible();
    const state = await saved(page);
    expect(state.records.filter((record) => record.prizeId)).toHaveLength(2);
    await page.getByRole("checkbox").first().focus();
    await page.keyboard.press("Space");
    await expect(page.getByText("당첨 2명 중 1명 수령")).toBeVisible();
    await expect(page.getByRole("checkbox").first()).toBeFocused();
    await page.reload();
    await expect(page.getByRole("checkbox").first()).toBeChecked();
  });

  test("스페이스바는 초점이 없으면 돌리고, 다른 버튼에 있으면 돌리지 않는다", async ({ page }) => {
    await open(page, begun(people(5), [["쿠폰", 5]]));
    await page.getByRole("button", { name: /소리/ }).focus();
    await page.keyboard.press("Space");
    expect((await saved(page)).pending).toBeNull();
    await expect(page.getByRole("button", { name: "소리 끄기" })).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press("Space");
    expect((await saved(page)).pending).not.toBeNull();
  });

  test("저장할 수 없으면 돌리지 않고 이유를 알린다", async ({ page }) => {
    await open(page, begun(people(5), [["쿠폰", 5]]));
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("QuotaExceededError"); }; });
    await page.getByRole("button", { name: spin }).click();
    await expect(page.locator(".notice")).toContainText("저장하지 못해");
    await expect(page.getByRole("button", { name: spin })).toBeEnabled();
    expect((await saved(page)).pending).toBeNull();
  });

  test("두 탭에서 열어도 같은 차례를 두 번 뽑지 않는다", async ({ page, context }) => {
    await open(page, begun(people(5), [["쿠폰", 5]]));
    const other = await context.newPage();
    await other.goto("/");
    await expect(other.getByRole("button", { name: spin })).toBeVisible();
    await page.getByRole("button", { name: spin }).click();
    await expect(other.getByRole("button", { name: ok })).toBeVisible();
    await other.getByRole("button", { name: ok }).click();
    await expect(page.getByRole("button", { name: spin })).toBeVisible();
    expect((await saved(page)).records).toHaveLength(1);
  });

  test("꽝이 나와도 누가 돌렸는지 보여주고 읽어준다", async ({ page }) => {
    const state = awaiting(begun(["김민수", "이서연"], [["텀블러", 1]]), "blank");
    const turn = state.participants.find((participant) => participant.id === state.queue[0])!.label;
    await open(page, state);
    await expect(page.locator(".turn")).toContainText(`${turn} 님`);
    await expect(page.locator(".turn-name")).toHaveText("꽝. 다음 차례에 다시 돌립니다");
    await expect(page.locator("#announcer")).toHaveText(`${turn} 님, 꽝. 다음 차례에 다시 돌립니다`);
  });

  test("수령을 저장하지 못하면 체크가 풀린다", async ({ page }) => {
    let state = begun(people(5), [["쿠폰", 5]]);
    while (!state.records.some((record) => record.prizeId)) state = advance(state, 1);
    await open(page, state);
    const box = page.getByRole("checkbox").first();
    await box.click();
    await expect(box).toBeChecked();
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("QuotaExceededError"); }; });
    await box.click();
    await expect(box).toBeChecked();
    await expect(page.locator(".notice")).toContainText("저장하지 못해");
  });

  test("차례를 맨 뒤로 보낸다", async ({ page }) => {
    const state = begun(people(3), [["쿠폰", 1]]);
    await open(page, state);
    await page.getByRole("button", { name: "맨 뒤로 보내기" }).click();
    expect((await saved(page)).queue).toEqual([state.queue[1], state.queue[2], state.queue[0]]);
  });
});
