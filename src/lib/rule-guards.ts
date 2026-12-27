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

export function Fetch({ targetChain }: ParsedTicket) {
  return targetChain.some((step) => /fetch|Copy data to Raw layer|copy_data_to_lake/i.test(step));
}

export function Central({ targetChain }: ParsedTicket) {
  return targetChain.includes('Upload entity to Central');
}
