import { readFile, writeFile } from "node:fs/promises";
import { checkMetaContainer } from "./instagram-container.mjs";

// A receipt contains identifiers only. An ambiguous POST is never repeated.
export async function runContainerCheck(options, receiptPath) {
  if (!receiptPath) throw Error("A durable receipt path is required.");
  let receipt;
  try {
    receipt = JSON.parse(await readFile(receiptPath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (
    receipt &&
    (receipt.provider !== options.provider ||
      receipt.username !== options.username ||
      !receipt.containerId)
  )
    throw Error(
      "Existing attempt needs manual reconciliation. No replacement container was created.",
    );
  if (!receipt)
    await writeFile(
      receiptPath,
      JSON.stringify({
        provider: options.provider,
        username: options.username,
        status: "creating",
      }),
      { flag: "wx", mode: 0o600 },
    );
  const result = await checkMetaContainer({
    provider: options.provider,
    token: options.token,
    username: options.username,
    videoUrl: options.videoUrl,
    containerId: receipt?.containerId,
    onCreated: async (record) =>
      writeFile(
        receiptPath,
        JSON.stringify({ ...record, status: "processing" }),
        { mode: 0o600 },
      ),
  });
  await writeFile(receiptPath, JSON.stringify(result), { mode: 0o600 });
  return result;
}
