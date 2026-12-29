import type { ApiErrorCode } from '@drownlight/protocol';

export const STATUS = {
  badRequest: 400,
  unauthorized: 401,
  notFound: 404,
  outOfDate: 409,
  tooLarge: 413,
  illegalMove: 422,
  internal: 500,
} as const satisfies Record<ApiErrorCode, number>;

/** An error the player should hear about. Anything else becomes a plain "internal" error. */
export class AppError extends Error {
  readonly code: ApiErrorCode;
  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}
