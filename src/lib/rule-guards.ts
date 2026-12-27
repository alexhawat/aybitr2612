import type { ParsedTicket } from './schemas.js';

export function Full({ targetChain }: ParsedTicket) {
  return (
    targetChain.some((step) => /\bFull\b/i.test(step)) &&
    !targetChain.some((step) => /\b(?:Incremental|Delta)\b/i.test(step))
  );
}

export function Source({ innermostError }: ParsedTicket) {
  return innermostError.includes("Failure happened on 'Source' side");
}

export function Sink({ innermostError }: ParsedTicket) {
  return innermostError.includes("Failure happened on 'Sink' side");
}

// A fetch pipeline may also log to a target database. Only the failing step implies a side.
export function SourceLeaf({ targetChain }: ParsedTicket) {
  const leaf = targetChain.at(-1) ?? '';
  return (
    /^(?:Read source schema|Lookup source columns|Copy data to Raw layer|copy_data_to_lake)$/i.test(leaf) ||
    /^Lookup(?: .+ on)? source$/i.test(leaf) ||
    /^Fetch(?: (?:source(?: table)?|(?:Raw )?<SOURCE_TABLE>)(?: Full| Incremental| Delta)?)?$/i.test(leaf)
  );
}

export function Central({ targetChain }: ParsedTicket) {
  return targetChain.includes('Upload entity to Central');
}
