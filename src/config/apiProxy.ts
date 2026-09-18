const DEFAULT_API_PROXY_TARGET = "http://127.0.0.1:3101";

export function createLocalApiProxy(env: Record<string, string | undefined> = {}) {
  const target = env.VITE_API_PROXY_TARGET?.trim() || DEFAULT_API_PROXY_TARGET;
  return {
    target,
    changeOrigin: false,
    secure: false,
  } as const;
}

export const localApiProxy = createLocalApiProxy();
