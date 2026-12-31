import 'server-only';

import type { ZodType } from 'zod';
import { sql } from '@/lib/db/postgres';
import { PrivateNumberMask } from './mask-private';
import { OPENROUTER_PRIVATE_ROUTING } from './openrouter-privacy';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const TIMEOUT_MS = 100_000;
const DEFAULT_MODEL = 'anthropic/claude-sonnet-5.6';
/** Held against the monthly limit while a request runs. */
const RESERVED_COST_USD = 0.15;

export type AiGatewayErrorCode =
  | 'disabled'
  | 'not_configured'
  | 'limit_reached'
  | 'unavailable'
  | 'bad_reply';

export class AiGatewayError extends Error {
  constructor(public readonly code: AiGatewayErrorCode) {
    super(`AI request failed: ${code}`);
    this.name = 'AiGatewayError';
  }
}

type Reply = {
  choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
};

/** Reading and questions use a faster model than letters. Both are settings. */
export type AiModelSetting = 'draft_model' | 'read_model';
export type AiImage = { contentType: 'image/jpeg' | 'image/png'; base64: string };

async function startRun(input: {
  purpose: string;
  userId: string;
  draftId?: string;
  model?: AiModelSetting;
}): Promise<{ id: string; model: string }> {
  return sql.begin(async (tx) => {
    // One request at a time decides whether the monthly limit has room.
    await tx`select pg_advisory_xact_lock(hashtext('ai-monthly-limit'))`;
    const rows = await tx<{ key: string; value: unknown }[]>`
      select key, value from "AiSetting"`;
    const settings = new Map(rows.map((row) => [row.key, row.value]));
    if (settings.get('enabled') === false) throw new AiGatewayError('disabled');

    const limit = Number(settings.get('monthly_limit_usd') ?? 0);
    const [{ spent }] = await tx<{ spent: string }[]>`
      select coalesce(sum(cost_usd), 0)::text as spent from "AiRun"
      where created_at >= date_trunc('month', now() at time zone 'Asia/Kolkata')
        at time zone 'Asia/Kolkata'`;
    if (Number(spent) + RESERVED_COST_USD > limit) {
      throw new AiGatewayError('limit_reached');
    }

    const model = String(settings.get(input.model ?? 'draft_model') ?? DEFAULT_MODEL);
    const [run] = await tx<{ id: string }[]>`
      insert into "AiRun" (purpose, model, user_id, draft_id, cost_usd)
      values (${input.purpose}, ${model}, ${input.userId}, ${input.draftId ?? null},
        ${RESERVED_COST_USD})
      returning id`;
    return { id: run.id, model };
  }) as Promise<{ id: string; model: string }>;
}

/**
 * The only way letter text reaches an outside AI service: applies masking,
 * no-retention routing, the monthly limit and the usage log.
 * Callers must exclude restricted records before building the prompt.
 * Private numbers cannot be masked inside `images`, only in text.
 */
export async function runStructuredAi<T>(input: {
  purpose: string;
  userId: string;
  draftId?: string;
  system: string;
  prompt: string;
  images?: AiImage[];
  model?: AiModelSetting;
  /** For questions people wait on: the model thinks less before answering. */
  quick?: boolean;
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  schema: ZodType<T>;
}): Promise<T> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new AiGatewayError('not_configured');

  const run = await startRun(input);
  const mask = new PrivateNumberMask();
  let usage: Reply['usage'];
  let sent = false;

  const finish = (status: 'ok' | 'error', errorCode?: string) => {
    // Without a reported cost, keep the reservation if the request went out.
    const cost = usage?.cost ?? (sent ? RESERVED_COST_USD : 0);
    return sql`
      update "AiRun" set status = ${status}, error_code = ${errorCode ?? null},
        input_tokens = ${usage?.prompt_tokens ?? null},
        output_tokens = ${usage?.completion_tokens ?? null},
        cost_usd = ${cost}
      where id = ${run.id}`;
  };

  try {
    const body = JSON.stringify({
      model: run.model,
      messages: [
        { role: 'system', content: input.system },
        {
          role: 'user',
          content: input.images?.length
            ? [
                { type: 'text', text: mask.mask(input.prompt) },
                ...input.images.map((image) => ({
                  type: 'image_url',
                  image_url: { url: `data:${image.contentType};base64,${image.base64}` },
                })),
              ]
            : mask.mask(input.prompt),
        },
      ],
      max_tokens: 6000,
      ...(input.quick ? { reasoning: { effort: 'low' } } : {}),
      provider: { ...OPENROUTER_PRIVATE_ROUTING, require_parameters: true },
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: input.schemaName,
          strict: true,
          schema: input.jsonSchema,
        },
      },
    });
    sent = true;
    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      sent = false; // Refused requests are not charged.
      console.error('AI provider refused the request', response.status);
      throw new AiGatewayError('unavailable');
    }
    const reply = (await response.json()) as Reply;
    usage = reply.usage;
    const choice = reply.choices?.[0];
    if (!choice?.message?.content || choice.finish_reason === 'length') {
      throw new AiGatewayError('bad_reply');
    }
    let parsed: unknown;
    try {
      // Unmask inside the JSON text; the masked values never need escaping.
      parsed = JSON.parse(mask.unmask(choice.message.content));
    } catch {
      throw new AiGatewayError('bad_reply');
    }
    const result = input.schema.safeParse(parsed);
    if (!result.success) throw new AiGatewayError('bad_reply');
    await finish('ok');
    return result.data;
  } catch (error) {
    const failure =
      error instanceof AiGatewayError ? error : new AiGatewayError('unavailable');
    if (!(error instanceof AiGatewayError)) {
      console.error('AI request failed', error instanceof Error ? error.name : 'unknown');
    }
    await finish('error', failure.code).catch(() => {});
    throw failure;
  }
}
