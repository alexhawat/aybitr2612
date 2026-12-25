/** Thrown by structure stubs until their build stage lands. See docs/BUILD_PLAN.md. */
export class NotImplementedError extends Error {
  constructor(what: string, stage: string) {
    super(`${what} is not implemented yet (${stage})`);
    this.name = 'NotImplementedError';
  }
}
