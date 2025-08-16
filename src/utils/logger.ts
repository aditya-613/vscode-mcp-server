export class Logger {
  private static instance: Logger;
  private logLevel: string;
  private enableTimestamps: boolean;

  constructor() {
    this.logLevel = process.env.MCP_LOG_LEVEL || 'info';
    this.enableTimestamps = process.env.MCP_TIMESTAMPS !== 'false';
  }

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private shouldLog(level: string): boolean {
    const levels = ['error', 'warn', 'info', 'debug'];
    const currentLevelIndex = levels.indexOf(this.logLevel);
    const messageIndex = levels.indexOf(level);
    return messageIndex <= currentLevelIndex;
  }

  private formatMessage(level: string, message: string, meta?: any): string {
    const timestamp = this.enableTimestamps ? new Date().toISOString() : '';
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
    return `${timestamp} [${level.toUpperCase()}] ${message}${metaStr}`;
  }

  error(message: string, meta?: any): void {
    if (this.shouldLog('error')) {
      console.error(this.formatMessage('error', message, meta));
    }
  }

  warn(message: string, meta?: any): void {
    if (this.shouldLog('warn')) {
      console.error(this.formatMessage('warn', message, meta));
    }
  }

  info(message: string, meta?: any): void {
    if (this.shouldLog('info')) {
      console.error(this.formatMessage('info', message, meta));
    }
  }

  debug(message: string, meta?: any): void {
    if (this.shouldLog('debug')) {
      console.error(this.formatMessage('debug', message, meta));
    }
  }

  logToolCall(toolName: string, args: any, duration?: number): void {
    this.info(`Tool called: ${toolName}`, { args, duration });
  }

  logToolError(toolName: string, error: string): void {
    this.error(`Tool error: ${toolName}`, { error });
  }

  logToolSuccess(toolName: string, result: any): void {
    this.debug(`Tool success: ${toolName}`, { result });
  }
}

export const logger = Logger.getInstance();

// Performance monitoring
export class PerformanceMonitor {
  private static metrics = new Map<string, any>();

  static startTimer(label: string): string {
    const timerId = `${label}_${Date.now()}_${Math.random()}`;
    this.metrics.set(timerId, {
      label,
      startTime: process.hrtime.bigint(),
      type: 'timer'
    });
    return timerId;
  }

  static endTimer(timerId: string): number {
    const metric = this.metrics.get(timerId);
    if (metric && metric.type === 'timer') {
      const endTime = process.hrtime.bigint();
      const duration = Number(endTime - metric.startTime) / 1_000_000; // Convert to milliseconds
      this.metrics.delete(timerId);
      
      logger.debug(`Performance: ${metric.label} took ${duration.toFixed(2)}ms`);
      return duration;
    }
    return 0;
  }

  static incrementCounter(label: string): void {
    const existing = this.metrics.get(label) || { count: 0, type: 'counter' };
    existing.count++;
    this.metrics.set(label, existing);
  }

  static getMetrics(): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, value] of this.metrics) {
      if (value.type === 'counter') {
        result[key] = value.count;
      }
    }
    return result;
  }

  static resetMetrics(): void {
    this.metrics.clear();
  }
}

// Tool execution wrapper with logging and monitoring
export function withMonitoring<T extends any[], R>(
  toolName: string,
  fn: (...args: T) => Promise<R>
) {
  return async (...args: T): Promise<R> => {
    const timerId = PerformanceMonitor.startTimer(`tool_${toolName}`);
    PerformanceMonitor.incrementCounter(`${toolName}_calls`);
    
    try {
      logger.logToolCall(toolName, args);
      const result = await fn(...args);
      const duration = PerformanceMonitor.endTimer(timerId);
      logger.logToolSuccess(toolName, { success: true, duration });
      return result;
    } catch (error) {
      PerformanceMonitor.endTimer(timerId);
      PerformanceMonitor.incrementCounter(`${toolName}_errors`);
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.logToolError(toolName, errorMessage);
      throw error;
    }
  };
}
