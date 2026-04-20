export const CLog = {
  error: (...args: any[]) => {
    console.error('[DyCast]', ...args);
  },
  log: (...args: any[]) => {
    console.log('[DyCast]', ...args);
  },
  warn: (...args: any[]) => {
    console.warn('[DyCast]', ...args);
  }
};

export const logUserCast = (...args: any[]) => {
  console.log('[DyCast Message]', ...args);
};
