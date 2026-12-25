/**
 * The batch: load and validate, run resolve-ticket for each ticket with
 * bounded concurrency, write the output.
 * Specification: docs/ARCHITECTURE.md
 */
export const RESOLVE_TICKETS_WORKFLOW_ID = 'resolve-tickets';

// The workflow is defined in stage 4.
