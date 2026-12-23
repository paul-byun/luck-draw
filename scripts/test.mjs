// VS Code가 작업 폴더를 "d:"로 열면 Vitest가 자기 모듈을 "d:"와 "D:"로 두 번 읽어 모든 테스트가 실패한다.
// 실제 경로의 대소문자로 맞춘 뒤 실행한다.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";

const root = realpathSync.native(process.cwd()).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const vitest = join(root, "node_modules", "vitest", "vitest.mjs");
const { status } = spawnSync(process.execPath, [vitest, "run", ...process.argv.slice(2)], { cwd: root, stdio: "inherit" });
process.exit(status ?? 1);
