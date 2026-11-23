import pino, { type Logger } from "pino";

const REDACT_PATHS = [
  "password",
  "*.password",
  "pass",
  "*.pass",
  "token",
  "*.token",
  "accessToken",
  "refreshToken",
  "secret",
  "*.secret",
  "cookie",
  "*.cookie",
  "headers.cookie",
  "headers.authorization",
  "req.headers.cookie",
  "req.headers.authorization",
  "session.token",
];

// Emit pure JSON to stdout without worker-thread transports so output: "standalone"
// runs cleanly in production containers without bundling pino-pretty or thread-stream workers.
export const logger: Logger = pino({
  level:
    process.env.LOG_LEVEL ??
    (process.env.NODE_ENV === "production" ? "info" : "debug"),
  base: {
    service: "it-dashboard",
    env: process.env.NODE_ENV ?? "development",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  redact: {
    paths: REDACT_PATHS,
    censor: "[REDACTED]",
  },
});

export function createChildLogger(
  module: string,
  bindings?: Record<string, unknown>
): Logger {
  return logger.child({ module, ...bindings });
}
