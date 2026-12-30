// extension/src/agy/hook.ts
import { spawn } from "node:child_process";
import { existsSync, mkdirSync as mkdirSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname, join as join2 } from "node:path";
import { fileURLToPath } from "node:url";

// extension/src/agy/files.ts
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
var STATE = join(process.env.PLUGIN_DATA || join(process.env.ANTIGRAVITY_CLI_HOME || join(homedir(), ".gemini", "antigravity-cli"), "plugin_data", "pirc"), "bridges");
var ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var agyClaim = (pid) => `agy-${pid}`;
var conversationFile = (pid) => join(STATE, `${agyClaim(pid)}.conv`);
function running(name) {
  try {
    const pid = Number(readFileSync(join(STATE, `${name}.pid`), "utf8"));
    if (!pid) return false;
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// extension/src/agy/held.ts
import { execFile, execFileSync } from "node:child_process";
var LOCK = /\/presence\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.lock$/;
function heldIn(lsof) {
  const ids = new Set(lsof.split("\n").filter((l) => l.startsWith("n")).map((l) => LOCK.exec(l.slice(1))?.[1]).filter((x) => !!x));
  return ids.size === 1 ? [...ids][0] : void 0;
}
function heldConversationSync(pid) {
  try {
    return heldIn(execFileSync("lsof", ["-n", "-a", "-p", String(pid), "-Fn"], { timeout: 3e3, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch (e) {
    const out = e.stdout;
    return out ? heldIn(out) : void 0;
  }
}

// extension/src/agy/hook.ts
async function hook() {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  process.stdout.write("{}\n");
  let e;
  try {
    e = JSON.parse(input || "{}");
  } catch {
    return;
  }
  const conv = e.conversationId ?? "";
  if (!ID.test(conv)) return;
  mkdirSync2(STATE, { recursive: true, mode: 448 });
  if (e.hookEventName === "Stop") {
    writeFileSync2(join2(STATE, `${conv}.stop`), `${Date.now()}
`, { flag: "a", mode: 384 });
    return;
  }
  if (running(conv)) return;
  if (existsSync(join2(STATE, `${agyClaim(process.ppid)}.wait`)) && running(agyClaim(process.ppid))) {
    const held = heldConversationSync(process.ppid);
    if (held && held !== conv) return;
    writeFileSync2(conversationFile(process.ppid), conv, { mode: 384 });
    return;
  }
  const folder = typeof e.cwd === "string" && e.cwd.startsWith("/") ? e.cwd : "";
  const bridge = join2(dirname(fileURLToPath(import.meta.url)), "bridge.mjs");
  spawn(process.execPath, [bridge, conv, String(process.ppid), folder], { detached: true, stdio: "ignore", env: process.env, cwd: folder || void 0 }).unref();
}
await hook();
