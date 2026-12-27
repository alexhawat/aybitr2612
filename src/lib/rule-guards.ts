import type { ParsedTicket, RuleCondition } from './schemas.js';

type Check = readonly [condition: string, value: string | boolean | undefined];

// A string is a literal witness. Absence checks carry no fabricated quote.
export function checks(...tests: Check[]): RuleCondition[] | false {
  const conditions: RuleCondition[] = [];
  for (const [condition, value] of tests) {
    if (!value) return false;
    conditions.push(typeof value === 'string' ? { condition, evidence: value } : { condition });
  }
  return conditions;
}

export function fullLoad({ targetChain }: ParsedTicket): Check[] {
  return [
    ['Full load step', targetChain.find((step) => /\bFull\b/i.test(step))],
    ['No incremental or delta step', !targetChain.some((step) => /\b(?:Incremental|Delta)\b/i.test(step))],
  ];
}

export function Source({ innermostError }: ParsedTicket) {
  const marker = "Failure happened on 'Source' side";
  return innermostError.includes(marker) && marker;
}

export function Sink({ innermostError }: ParsedTicket) {
  const marker = "Failure happened on 'Sink' side";
  return innermostError.includes(marker) && marker;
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

export function centralStep({ targetChain }: ParsedTicket) {
  return (
    targetChain.find((step) => step === 'Upload entity to Central') ??
    targetChain.find((step) => /^Central MW (?:Daily|Full|Incremental|Delta) Load$/.test(step))
  );
}

export function CentralLanding(ticket: ParsedTicket) {
  const last = ticket.targetChain.at(-1);
  const post = last === 'POST announcement';
  const delivery = last === 'Send file and Announce' || last === 'Wait for non-empty file' || post;
  return checks(
    ['Central load', centralStep(ticket)],
    ['Landing activity', delivery && last],
    ...(post
      ? ([
          [
            'Announcement parent',
            ticket.targetChain.at(-2) === 'Send file and Announce' && 'Send file and Announce',
          ],
        ] as const)
      : []),
  );
}
