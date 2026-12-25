/**
 * One ticket through the tiers: parse, rules, classifier, matcher, verify,
 * judge, render.
 * Specification: docs/ARCHITECTURE.md
 */
export const RESOLVE_TICKET_WORKFLOW_ID = 'resolve-ticket';

// The workflow is defined in stage 4 (matcher path) and extended in stages 6 to 8.
