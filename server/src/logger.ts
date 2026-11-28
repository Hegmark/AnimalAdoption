import pino from 'pino';

// Structured JSON logger. Level is configurable via LOG_LEVEL (default: info).
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
});
