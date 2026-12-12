import { spawnSync } from "node:child_process";
const basePath = process.env.BASE_PATH || "/";
const port = process.env.PORT || "5173";

if (!basePath || !port) {
  throw new Error("Could not read the preview path and port from the artifact configuration.");
}

const env = {
  ...process.env,
  PORT: process.env.PORT || port,
  BASE_PATH: process.env.BASE_PATH || basePath,
};

for (const args of [
  ["run", "build"],
  ["run", "test:navigation:static"],
  ["run", "test:navigation:browser"],
]) {
  const result = spawnSync("pnpm", args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
