import { spawnSync } from "node:child_process";

const result = spawnSync("npm.cmd", ["run", "build"], {
  cwd: process.cwd(),
  stdio: "inherit",
  shell: true,
  windowsHide: true,
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
