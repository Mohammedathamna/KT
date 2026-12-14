import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { SYSTEM_PROMPT, userMessage } from "./prompt";
import { type ModelReport, modelReportSchema } from "./schemas";

/**
 * Writes a report with Claude (decision 0013, item 1): structured output from the Zod schema,
 * adaptive thinking at high effort, and the server-side refusal fallback.
 */

export interface WriterResult {
  report: ModelReport;
  model: string;
  usage: { inputTokens: number; outputTokens: number };
}

export class WriterError extends Error {
  constructor(
    readonly reason: "refusal" | "max_tokens" | "unparsed",
    readonly usage: { inputTokens: number; outputTokens: number },
  ) {
    super(`Report writer failed: ${reason}`);
    this.name = "WriterError";
  }
}

let client: Anthropic | undefined;

function getClient(apiKey: string): Anthropic {
  // A server key, passed explicitly; SDK retries cover rate limits and temporary errors.
  client ??= new Anthropic({ apiKey, maxRetries: 2 });
  return client;
}

export async function writeWithClaude(input: { apiKey: string; model: string; data: string; previousProblems?: string[] }): Promise<WriterResult> {
  // Streaming: thinking plus a full report can be long, and a long non-streaming request would time out.
  const response = await getClient(input.apiKey)
    .beta.messages.stream({
    model: input.model,
    max_tokens: 64000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(modelReportSchema) },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userMessage(input.data, input.previousProblems) }],
  })
    .finalMessage();

  const usage = { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
  if (response.stop_reason === "refusal") throw new WriterError("refusal", usage);
  if (response.stop_reason === "max_tokens") throw new WriterError("max_tokens", usage);
  const parsed = modelReportSchema.safeParse(response.parsed_output);
  if (!parsed.success) throw new WriterError("unparsed", usage);
  // response.model names the model that answered (it differs when the fallback ran).
  return { report: parsed.data, model: response.model, usage };
}
