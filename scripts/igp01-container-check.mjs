import { runContainerCheck } from "./lib/instagram-receipt.mjs";

// Read a single private JSON input from stdin. Tokens and signed URLs are never printed.
let input = "";
for await (const chunk of process.stdin) {
  input += chunk;
  if (input.length > 20000) throw Error("Input is too large.");
}
try {
  const options = JSON.parse(input);
  const result = await runContainerCheck(options, process.argv[2]);
  console.log(JSON.stringify(result));
  if (result.status !== "FINISHED") process.exitCode = 2;
} catch {
  console.error(
    "Instagram container check did not complete. Check configuration and existing container status before retrying.",
  );
  process.exitCode = 1;
}
