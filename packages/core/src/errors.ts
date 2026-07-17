export class PDFForgeError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly hint?: string;

  constructor(code: string, message: string, statusCode: number, hint?: string) {
    super(message);
    this.name = 'PDFForgeError';
    this.code = code;
    this.statusCode = statusCode;
    this.hint = hint;
  }

  get retryable(): boolean {
    return this.statusCode >= 500 || this.code === 'network_error' || this.code === 'timeout';
  }

  get isAuthError(): boolean {
    return this.code === 'unauthorized' || this.code === 'invalid_key' || this.code === 'invalid_key_format';
  }

  get isLimitError(): boolean {
    return this.code === 'rate_limited' || this.code === 'quota_exceeded';
  }
}

export function parseErrorBody(
  statusCode: number,
  body: { error?: string; message?: string; hint?: string },
): PDFForgeError {
  return new PDFForgeError(
    body.error || 'unknown_error',
    body.message || `Request failed with status ${statusCode}`,
    statusCode,
    body.hint,
  );
}
