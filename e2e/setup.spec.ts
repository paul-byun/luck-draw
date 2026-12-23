import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { advance, begun, open, people, prepared, saved, STATE_KEY } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const addNames = "명단에 넣기";
const names = "이름 (여러 명은 줄바꿈이나 쉼표로 구분)";

test("입력 오류에 원인과 해결 방법을 알린다", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("button", { name: "추첨 시작" })).toBeDisabled();
  await expect(page.locator(".start-hint")).toHaveText("참가자와 경품을 넣으면 시작할 수 있습니다");
  await page.getByLabel(names).fill("김민수, 이서연, 김민수");
  await page.getByRole("button", { name: addNames }).click();
  await expect(page.getByRole("alert").filter({ hasText: "김민수" })).toContainText("소속을 붙여");
  await expect(page.locator(".roster li")).toHaveCount(2);

  await page.getByLabel(names).fill("박지훈 010-1234-5678");
  await page.getByRole("button", { name: addNames }).click();
  await expect(page.locator(".roster li")).toHaveCount(2);
  await expect(page.locator("main")).not.toContainText("1234");
  await expect(page.getByLabel(names)).toHaveValue("");

  await page.getByLabel("시작 번호").fill("1");
  await page.getByLabel("끝 번호").fill("50");
  await page.getByRole("button", { name: "번호 만들기" }).click();
  await expect(page.getByText("참가자 52명")).toBeVisible();

  await page.getByLabel("경품 이름").fill("쿠폰");
  await page.getByLabel("수량").fill("24");
  await page.getByRole("button", { name: "경품 넣기" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "23개까지" })).toBeVisible();
});

test("같은 경품은 합칠지 묻고, 수정과 삭제가 된다", async ({ page }) => {
  await open(page, prepared(["가"], [["쿠폰", 2]]));
  await page.getByLabel("경품 이름").fill("쿠폰");
  await page.getByLabel("수량").fill("3");
  await page.getByRole("button", { name: "경품 넣기" }).click();
  await page.getByRole("button", { name: "합치기" }).click();
  await expect(page.locator(".prize-list")).toContainText("5개");
  await expect(page.getByText("경품이 참가자보다 많아 4개가 남습니다")).toBeVisible();
  await page.getByRole("button", { name: "쿠폰 수정" }).click();
  await page.locator(".prize-edit").getByLabel("수량").fill("1");
  await page.locator(".prize-edit").getByRole("button", { name: "저장" }).click();
  await expect(page.locator(".prize-list")).toContainText("1개");
  await page.getByRole("button", { name: "쿠폰 삭제" }).click();
  expect((await saved(page)).prizes).toEqual([]);
});

test("HTML을 붙여 넣어도 글자로만 나온다", async ({ page }) => {
  const long = "<img src=x onerror=alert(1)>";
  const short = "<svg onload=alert()>";
  let dialogs = 0;
  page.on("dialog", (dialog) => { dialogs++; void dialog.dismiss(); });
  const noInjection = async () => expect(await page.locator("img, svg[onload]").count()).toBe(0);

  await open(page);
  await page.getByLabel(names).fill(`${long}\n${short}`);
  await page.getByRole("button", { name: addNames }).click();
  await expect(page.getByRole("alert").filter({ hasText: long })).toBeVisible();
  await expect(page.locator(".roster")).toContainText(short);
  await noInjection();
  await page.getByLabel("경품 이름").fill(short);
  await page.getByRole("button", { name: "경품 넣기" }).click();
  await page.getByRole("button", { name: "추첨 시작" }).click();
  await expect(page.locator(".turn-name")).toContainText(short);
  await noInjection();
  for (let i = 0; i < 100 && (await page.locator(".drawing").count()) > 0; i++) {
    await page.getByRole("button", { name: "돌리기" }).click();
    await page.getByRole("button", { name: "확인" }).click();
  }
  await expect(page.locator(".result")).toContainText(short);
  await noInjection();
  expect(dialogs).toBe(0);
});

test("외부로 요청하지 않고, 연 뒤에 인터넷이 끊겨도 새 글자까지 제 글꼴로 나온다", async ({ page, context }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await open(page);
  expect(await page.evaluate(() => [...document.fonts].map((font) => font.status))).toEqual(Array(6).fill("loaded"));
  const beforeOffline = requests.length;
  await context.setOffline(true);
  await page.getByLabel(names).fill("뷁쀍, 홍길동");
  await page.getByRole("button", { name: addNames }).click();
  await page.getByLabel("경품 이름").fill("텀블러");
  await page.getByRole("button", { name: "경품 넣기" }).click();
  await page.getByRole("button", { name: "추첨 시작" }).click();
  await page.getByRole("button", { name: "돌리기" }).click();
  await expect(page.getByRole("button", { name: "확인" })).toBeVisible();
  expect(requests.length).toBe(beforeOffline);
  expect(requests.filter((url) => !url.startsWith("http://127.0.0.1:4183/") && !url.startsWith("data:"))).toEqual([]);
});

test("CSV를 저장한다", async ({ page }) => {
  await open(page, advance(begun(["=1+1", "이서연"], [["텀블러", 2]]), 500));
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "CSV로 저장" }).click()]);
  const bytes = await readFile(await file.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(bytes.toString("utf8")).toContain("'=1+1,텀블러");
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
});

test("초기화는 기록만 지우거나 전부 지운다", async ({ page }) => {
  await open(page, advance(begun(people(5), [["쿠폰", 3]]), 2));
  await page.getByRole("button", { name: "초기화" }).click();
  await page.getByRole("button", { name: "취소" }).click();
  expect((await saved(page)).records).toHaveLength(2);
  await page.getByRole("button", { name: "초기화" }).click();
  await page.getByRole("button", { name: "추첨 기록만 지우기" }).click();
  await expect(page.getByText("참가자 5명, 경품 3개")).toBeVisible();
  await page.getByRole("button", { name: "추첨 시작" }).click();
  await page.getByRole("button", { name: "초기화" }).click();
  await page.getByRole("button", { name: "명단과 경품까지 전부 지우기" }).click();
  await expect(page.getByText("참가자 0명, 경품 0개")).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), STATE_KEY)).toBeNull();
});

test("저장된 기록이 손상되면 멈추지 않고 초기화를 안내한다", async ({ page }) => {
  await open(page);
  await page.evaluate((key) => localStorage.setItem(key, '{"phase":"drawing"}'), STATE_KEY);
  await page.reload();
  await expect(page.getByRole("dialog")).toContainText("읽을 수 없습니다");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "지우고 새로 시작" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("참가자 0명, 경품 0개")).toBeVisible();
});

test("손상 안내가 떠 있는 동안 다른 탭에서 시작한 기록은 지우지 않는다", async ({ page, context }) => {
  await open(page);
  await page.evaluate((key) => localStorage.setItem(key, "깨짐"), STATE_KEY);
  await page.reload();
  await expect(page.getByRole("dialog")).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "지우고 새로 시작" }).click();
  await other.getByLabel(names).fill("김민수");
  await other.getByRole("button", { name: addNames }).click();
  await expect(page.locator(".roster")).toContainText("김민수");
  await page.getByRole("button", { name: "지우고 새로 시작" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await saved(page)).participants).toHaveLength(1);
});
