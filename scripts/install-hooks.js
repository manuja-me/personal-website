import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function isTruthy(value) {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized !== "" && normalized !== "0" && normalized !== "false";
}

function resolveLefthookBinary(cwd) {
  const binName = process.platform === "win32" ? "lefthook.cmd" : "lefthook";
  const cwdBin = path.join(cwd, "node_modules", ".bin", binName);
  if (existsSync(cwdBin)) {
    return cwdBin;
  }

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  return path.join(repoRoot, "node_modules", ".bin", binName);
}

const cwd = process.cwd();

if (isTruthy(process.env.CI) && !isTruthy(process.env.LEFTHOOK)) {
  process.exit(0);
}

if (!existsSync(path.join(cwd, ".git"))) {
  process.exit(0);
}

const lefthookBin = resolveLefthookBinary(cwd);
const result =
  process.platform === "win32"
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", lefthookBin, "install"], {
        cwd,
        stdio: "inherit",
      })
    : spawnSync(lefthookBin, ["install"], {
        cwd,
        stdio: "inherit",
      });

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
