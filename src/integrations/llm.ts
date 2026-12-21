// Forge LLM calls that must return JSON matching a schema: one retry, then the caller falls back.
import { chat } from '@forge/llm';
import { z } from 'zod';
import type { PromptMessages } from '../engine/prompts';

export const SONNET = 'claude-sonnet-5-5';
const MAX_TOKENS = 8000;

type Message = { role: 'system' | 'user' | 'assistant'; content: string };
/** Sends messages and returns the reply text. Injected in tests. */
export type ChatFn = (messages: Message[]) => Promise<string>;

export const forgeChat: ChatFn = async (messages) => {
  const response = await chat({ model: SONNET, messages, max_completion_tokens: MAX_TOKENS });
  const content = response.choices[0]?.message.content ?? '';
  return typeof content === 'string' ? content : content.map((part) => part.text).join('');
};

/** Describes a failed call for the logs. Leaves out reply text, which could quote incident content. */
export function describeLlmError(error: unknown): string {
  if (error instanceof z.ZodError) return `invalid reply: ${error.issues.slice(0, 5).map((issue) => `${issue.path.join('.')} ${issue.code}`).join(', ')}`;
  if (error instanceof SyntaxError) return 'invalid reply: broken JSON';
  if (!(error instanceof Error)) return 'unknown error';
  const { status, code } = error as { status?: number; code?: string };
  return [error.name, status, code, error.message.slice(0, 300)].filter(Boolean).join(' ');
}

export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('The reply has no JSON object');
  return JSON.parse(text.slice(start, end + 1));
}

export async function askJson<S extends z.ZodType>(schema: S, prompt: PromptMessages, send: ChatFn = forgeChat): Promise<z.infer<S>> {
  const messages: Message[] = [
    { role: 'system', content: prompt.system },
    { role: 'user', content: prompt.user },
  ];
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    let reply = '';
    try {
      reply = await send(messages);
      return schema.parse(extractJson(reply));
    } catch (error) {
      lastError = error;
      if (reply) {
        const detail = error instanceof Error ? error.message.slice(0, 800) : 'unknown error';
        messages.push(
          { role: 'assistant', content: reply },
          { role: 'user', content: `That reply was not valid: ${detail}\nReply again with only the corrected JSON object.` },
        );
      }
    }
  }
  throw lastError;
}
