import { OpenRouter } from "@openrouter/sdk";

const apiKey = process.env.OPENROUTER_API_KEY?.trim();
const model = process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";

if (!apiKey) {
  console.error("Set OPENROUTER_API_KEY in .env.local, then run pnpm check:openrouter.");
  process.exitCode = 1;
} else {
  try {
    const client = new OpenRouter({ apiKey, appTitle: "SafeSOS", timeoutMs: 20_000 });
    const response = await client.responses.send({
      responsesRequest: {
        model,
        store: false,
        maxOutputTokens: 256,
        input: "Reply with the single word OK.",
      },
    });

    const hasText = Boolean(
      response.outputText?.trim() ||
      response.output.some((item) =>
        item.type === "message" && item.content.some((part) => part.type === "output_text" && part.text.trim()),
      ),
    );
    if (response.status !== "completed" || !hasText) {
      console.error(`OpenRouter returned status '${response.status}' with text=${hasText}.`);
      process.exitCode = 1;
    } else {
      console.log(`OpenRouter connection succeeded with model ${model}.`);
    }
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error && typeof error.statusCode === "number"
        ? error.statusCode
        : undefined;
    const status = statusCode ? `, HTTP ${statusCode}` : "";
    console.error(`OpenRouter connection failed (${errorName}${status}). Check model availability and account limits.`);
    process.exitCode = 1;
  }
}
