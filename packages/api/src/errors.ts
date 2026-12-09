/** A failed API call: the HTTP status plus the problem details the Payani services send. */
export class ApiError extends Error {
  readonly status: number;
  /** Stable error code from the backend, for example "hold.seats_taken"; "network" when the server was not reached. */
  readonly code: string;
  /** Field errors of a validation problem (400), keyed by field name. */
  readonly fieldErrors: Record<string, string[]>;

  constructor(status: number, code: string, message: string, fieldErrors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
}

interface ProblemBody {
  title?: string | null;
  detail?: string | null;
  code?: string | null;
  errors?: Record<string, string[]> | null;
}

function isProblem(value: unknown): value is ProblemBody {
  return typeof value === 'object' && value !== null;
}

/** Builds an ApiError from a response status and its parsed body (problem details or anything else). */
export function toApiError(status: number, body: unknown): ApiError {
  if (isProblem(body)) {
    const code = body.code ?? (status === 401 ? 'auth.unauthorized' : `http.${status}`);
    const message = body.detail ?? body.title ?? `Request failed (${status}).`;
    return new ApiError(status, code, message, body.errors ?? {});
  }

  return new ApiError(
    status,
    status === 401 ? 'auth.unauthorized' : `http.${status}`,
    `Request failed (${status}).`,
  );
}

export function networkError(cause: unknown): ApiError {
  const error = new ApiError(0, 'network', 'Could not reach Payani. Check your internet connection.');
  (error as { cause?: unknown }).cause = cause;
  return error;
}
