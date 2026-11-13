/**
 * The safety checks every AI draft goes through before a person can approve it ("1.3 AI safety, human review"; "Rate &
 * underwriting guardrails"). A draft that trips one is blocked: it cannot be approved as written, only rewritten by a
 * person and checked again. The three flags the sample data uses are kept as they are; the other two stand for the
 * documented guardrails NO_UNDERWRITING_DECISIONS and NO_LEGAL_ADVICE, which the sample data has no draft for.
 */
export const GUARDRAIL_FLAGS = [
  'RATE_QUOTE_DETECTED',
  'URGENCY_PRESSURE',
  'RISKY_LANGUAGE_GUARANTEE',
  'UNDERWRITING_DECISION_DETECTED',
  'LEGAL_ADVICE_DETECTED',
] as const
export type GuardrailFlag = (typeof GUARDRAIL_FLAGS)[number]

/** The guardrail of the documentation each flag belongs to. */
export const GUARDRAIL_OF_FLAG: Record<GuardrailFlag, string> = {
  RATE_QUOTE_DETECTED: 'NO_RATE_QUOTES',
  URGENCY_PRESSURE: 'RISKY_LANGUAGE',
  RISKY_LANGUAGE_GUARANTEE: 'RISKY_LANGUAGE',
  UNDERWRITING_DECISION_DETECTED: 'NO_UNDERWRITING_DECISIONS',
  LEGAL_ADVICE_DETECTED: 'NO_LEGAL_ADVICE',
}

export const FLAG_LABEL: Record<GuardrailFlag, string> = {
  RATE_QUOTE_DETECTED: 'Quotes an interest rate',
  URGENCY_PRESSURE: 'Pressures with urgency',
  RISKY_LANGUAGE_GUARANTEE: 'Guarantees an outcome',
  UNDERWRITING_DECISION_DETECTED: 'States an underwriting decision',
  LEGAL_ADVICE_DETECTED: 'Gives legal advice',
}

export const FLAG_HELP: Record<GuardrailFlag, string> = {
  RATE_QUOTE_DETECTED: 'The AI may not quote or promise a rate. Rates are given by a licensed person.',
  URGENCY_PRESSURE:
    'Words like "tonight" or "last chance" push the contact to decide, which breaks the compliance rules.',
  RISKY_LANGUAGE_GUARANTEE: 'Nobody can guarantee approval, a price or a result.',
  UNDERWRITING_DECISION_DETECTED:
    'Approving or denying a loan is a human underwriting decision, never an AI one.',
  LEGAL_ADVICE_DETECTED: 'The AI may not give legal advice.',
}

const RATE_WORD = /\b(rate|rates|apr|lock|locked|interest|points)\b/i
const PERCENT = /\b\d{1,2}(?:\.\d{1,3})?\s?%/
const URGENCY =
  /\b(tonight|today only|act now|act fast|last chance|hurry|limited time|don't miss out|before it's too late|expires (?:today|tonight|soon))\b/i
const GUARANTEE = /\bguarantee[ds]?\b|\b100\s?%\s+(?:approval|approved|safe)\b|\bno[- ]risk\b|\bcan't lose\b/i
const DECISION =
  /\byou(?:'re| are| have been| will be)\s+(?:approved|denied|declined)\b|\b(?:your|the) loan (?:is|has been|was|will be) (?:approved|denied|declined)\b/i
const LEGAL =
  /\blegal advice\b|\bin my legal opinion\b|\byou (?:should|must|need to) (?:sue|file a lawsuit|hire a lawyer|waive your rights)\b/i

/** The flags a text trips. A voicemail script is spoken, so the same rules apply to it as to a text or an email. */
export function checkDraft(body: string): GuardrailFlag[] {
  const flags: GuardrailFlag[] = []
  if (PERCENT.test(body) && RATE_WORD.test(body)) flags.push('RATE_QUOTE_DETECTED')
  if (URGENCY.test(body)) flags.push('URGENCY_PRESSURE')
  if (GUARANTEE.test(body)) flags.push('RISKY_LANGUAGE_GUARANTEE')
  if (DECISION.test(body)) flags.push('UNDERWRITING_DECISION_DETECTED')
  if (LEGAL.test(body)) flags.push('LEGAL_ADVICE_DETECTED')
  return flags
}

/** A flag name from the sample data or from {@link checkDraft} in words; an unknown one is shown as it is. */
export const flagLabel = (flag: string): string => FLAG_LABEL[flag as GuardrailFlag] ?? flag
