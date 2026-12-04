import { spawn } from "node:child_process";

/** Fixed executable + argv, no shell. Bounded output, deadline and cancellation. */
export function mediaProcess(
  binary: string,
  args: string[],
  signal?: AbortSignal,
  timeoutMs = 120000,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      stdio: ["ignore", "pipe", "pipe"],
      signal,
      shell: false,
    });
    let stdout = "";
    let stderr = "";
    let failed = false;
    const timer = setTimeout(() => {
      failed = true;
      child.kill("SIGKILL");
      reject(new Error("Media tool exceeded its time limit"));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
      if (stdout.length > 4 * 1024 * 1024) {
        failed = true;
        child.kill("SIGKILL");
        reject(new Error("Media tool output exceeded its limit"));
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + String(chunk)).slice(-12000);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      failed = true;
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (failed) return;
      if (code !== 0)
        reject(
          new Error(`Media tool failed (${code}): ${stderr.slice(-2000)}`),
        );
      else resolve(stdout);
    });
  });
}
