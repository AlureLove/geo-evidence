import { readFileSync } from "node:fs";

export const TOOL_NAME = "geo-evidence";
export const SCHEMA_VERSION = "0.2.0";

function readPackageVersion(): string {
  try {
    const pkgUrl = new URL("../package.json", import.meta.url);
    const raw = readFileSync(pkgUrl, "utf8");
    const parsed = JSON.parse(raw) as { version?: unknown };
    if (typeof parsed.version === "string" && parsed.version.trim().length > 0) {
      return parsed.version.trim();
    }
  } catch {
    // 兜底使用内置版本号，避免异常打包路径导致启动失败
  }
  return "0.2.0";
}

export const TOOL_VERSION = readPackageVersion();
