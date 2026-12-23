import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // 브라우저를 한꺼번에 띄우면 보안 프로그램 검사로 첫 접속이 30초 넘게 밀리는 PC가 있다
  workers: 3,
  timeout: 60_000,
  reporter: "line",
  use: { baseURL: "http://127.0.0.1:4183", locale: "ko-KR" },
  webServer: {
    command: "npm run build && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4183 --strictPort",
    url: "http://127.0.0.1:4183",
    timeout: 120_000,
    reuseExistingServer: true,
  },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"] },
    { name: "webkit", use: devices["Desktop Safari"] },
  ],
});
