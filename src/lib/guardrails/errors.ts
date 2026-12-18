export class GuardrailError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "GuardrailError";
    this.code = code;
  }
}

export class ConcurrencyError extends Error {
  readonly code = "CONCURRENCY_CONFLICT";

  constructor(message: string) {
    super(message);
    this.name = "ConcurrencyError";
  }
}
