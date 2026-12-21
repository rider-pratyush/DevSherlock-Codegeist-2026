// Small authenticated JSON client. Errors never include credentials.
export interface Client {
  get<T>(path: string): Promise<T>;
  /** Like get, but returns undefined on 404. */
  find<T>(path: string): Promise<T | undefined>;
  post<T>(path: string, body: unknown): Promise<T>;
  postForm(path: string, form: URLSearchParams): Promise<void>;
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function createClient(baseUrl: string, email: string, token: string): Client {
  const authorization = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
  const send = async <T>(method: string, path: string, body?: string | URLSearchParams, json = false): Promise<T> => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: authorization, Accept: 'application/json', ...(json ? { 'Content-Type': 'application/json' } : {}) },
      body,
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    if (!response.ok) throw new HttpError(response.status, `${method} ${path} failed with ${response.status}: ${text.slice(0, 500)}`);
    return (text ? JSON.parse(text) : undefined) as T;
  };
  return {
    get: (path) => send('GET', path),
    find: (path) =>
      send<never>('GET', path).catch((error: unknown) => {
        if (error instanceof HttpError && error.status === 404) return undefined;
        throw error;
      }),
    post: (path, body) => send('POST', path, JSON.stringify(body), true),
    postForm: (path, form) => send('POST', path, form),
  };
}
