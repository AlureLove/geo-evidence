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
    // Fall back to the built-in version string so unusual bundle paths do not break startup.
  }
  return "0.16.1";
}

export const TOOL_VERSION = readPackageVersion();
