export interface AppErrorOptions {
  code?: string;
  cause?: unknown;
  details?: unknown;
  isOperational?: boolean;
}

export class AppError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;
  readonly isOperational: boolean;

  constructor(message: string, status: number, options: AppErrorOptions = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.isOperational = options.isOperational ?? status < 500;
    if (options.code !== undefined) this.code = options.code;
    if (options.cause !== undefined) {
      Object.defineProperty(this, 'cause', { value: options.cause, configurable: true });
    }
    if (options.details !== undefined) this.details = options.details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
