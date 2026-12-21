import { OpenRouter } from "@openrouter/sdk";
import type { OpenResponsesResult, ResponsesRequest } from "@openrouter/sdk/models";

/** Small typed wrapper for OpenRouter's Responses API. */
export class OpenRouterResponsesClient {
  private readonly client: OpenRouter;

  constructor(apiKey: string, appUrl?: string, timeoutMs = 25_000) {
    if (!apiKey.trim()) throw new Error("An OpenRouter API key is required.");
    this.client = new OpenRouter({
      apiKey,
      timeoutMs,
      appTitle: "SafeSOS",
      ...(appUrl ? { httpReferer: appUrl } : {}),
    });
  }

  send(request: ResponsesRequest): Promise<OpenResponsesResult> {
    return this.client.responses.send({ responsesRequest: { ...request, stream: false } });
  }
}
