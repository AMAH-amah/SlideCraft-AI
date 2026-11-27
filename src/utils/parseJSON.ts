/**
 * Robust JSON extraction from LLM responses.
 * Handles markdown fences, nested braces, and malformed outputs.
 */

export function extractJSON<T = Record<string, unknown>>(raw: string): T {
  // 1. Try direct parse first
  try {
    return JSON.parse(raw) as T;
  } catch {
    // continue
  }

  // 2. Strip markdown code fences
  let cleaned = raw.replace(/^```(?:json|JSON)?\s*\n?/gm, '').replace(/\n?```\s*$/gm, '');

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // continue
  }

  // 3. Find the outermost JSON object using brace counting
  const startIdx = cleaned.indexOf('{');
  if (startIdx === -1) {
    throw new JSONParseError('No JSON object found in response', raw);
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  let endIdx = -1;

  for (let i = startIdx; i < cleaned.length; i++) {
    const ch = cleaned[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (ch === '\\') {
      escaped = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }

  if (endIdx === -1) {
    throw new JSONParseError('Unbalanced braces in JSON', raw);
  }

  const jsonStr = cleaned.slice(startIdx, endIdx + 1);

  try {
    return JSON.parse(jsonStr) as T;
  } catch (e) {
    // 4. Last resort: try to fix common issues
    const fixed = jsonStr
      .replace(/,\s*}/g, '}')           // trailing commas
      .replace(/,\s*]/g, ']')           // trailing commas in arrays
      .replace(/'/g, '"')               // single quotes → double
      .replace(/(\w+)\s*:/g, '"$1":');  // unquoted keys

    try {
      return JSON.parse(fixed) as T;
    } catch {
      throw new JSONParseError(
        `Failed to parse JSON: ${e instanceof Error ? e.message : String(e)}`,
        raw
      );
    }
  }
}

export class JSONParseError extends Error {
  public rawContent: string;

  constructor(message: string, rawContent: string) {
    super(message);
    this.name = 'JSONParseError';
    this.rawContent = rawContent;
  }
}
