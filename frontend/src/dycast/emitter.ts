export type EventMap = Record<string, (...args: any[]) => void>;

export class Emitter<T extends EventMap> {
  private listeners: {
    [K in keyof T]?: Set<T[K]>;
  } = {};

  on<K extends keyof T>(event: K, handler: T[K]): void {
    if (!this.listeners[event]) {
      this.listeners[event] = new Set();
    }
    this.listeners[event]!.add(handler);
  }

  off<K extends keyof T>(event: K, handler: T[K]): void {
    const handlers = this.listeners[event];
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        delete this.listeners[event];
      }
    }
  }

  emit<K extends keyof T>(event: K, ...args: Parameters<T[K]>): void {
    const handlers = this.listeners[event];
    if (handlers) {
      const handlersCopy = new Set(handlers);
      handlersCopy.forEach(handler => {
        handler(...args);
      });
    }
  }

  once<K extends keyof T>(event: K, handler: T[K]): void {
    const onceHandler = (...args: Parameters<T[K]>) => {
      this.off(event, onceHandler as T[K]);
      handler(...args);
    };
    this.on(event, onceHandler as T[K]);
  }

  clear<K extends keyof T>(event?: K): void {
    if (event) {
      delete this.listeners[event];
    } else {
      this.listeners = {};
    }
  }
}
