/** Evidence is compared after normalization but returned verbatim (spec 05). */
export const MIN_EVIDENCE_LENGTH = 12;

const quotes = new Map([
  ['“', '"'],
  ['”', '"'],
  ['‘', "'"],
  ['’', "'"],
]);

/** Record UTF-16 indices because indexOf and slice use code units. */
function normalize(text: string, offsets?: number[]) {
  let result = '';
  for (const part of text.matchAll(/\s+|\S/g)) {
    const raw = part[0];
    if (/\s/.test(raw)) {
      if (!result || part.index + raw.length === text.length) continue;
      result += ' ';
    } else result += quotes.get(raw) ?? raw;
    offsets?.push(part.index);
  }
  return result;
}

export function normalizeText(text: string): string {
  return normalize(text);
}

export function findEvidenceSpan(evidence: string, rawText: string): string | null {
  const quote = normalizeText(evidence);
  if (Array.from(quote).length < MIN_EVIDENCE_LENGTH) return null;
  const offsets: number[] = [];
  const start = normalize(rawText, offsets).indexOf(quote);
  if (start < 0) return null;
  // Both ends are non-whitespace after trimming. Each maps to a single raw code unit.
  return rawText.slice(offsets[start], offsets[start + quote.length - 1]! + 1);
}

export function evidenceIsInTicket(evidence: string, rawText: string): boolean {
  return findEvidenceSpan(evidence, rawText) !== null;
}
