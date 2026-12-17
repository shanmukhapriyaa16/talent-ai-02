export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Unable to connect to the server. Please verify your connection and try again.',
      0
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    let message =
      response.status >= 500
        ? `Server error (${response.status}). Please try again shortly.`
        : `Authentication or request failed (${response.status}).`;

    if (contentType.includes('application/json')) {
      try {
        const errData = (await response.json()) as { error?: string; message?: string };
        if (errData?.error) message = errData.error;
        else if (errData?.message) message = errData.message;
      } catch {
        // Keep friendly fallback message
      }
    } else {
      try {
        const text = (await response.text()).trim();
        if (text && !text.startsWith('<') && text.length < 240) {
          message = text;
        }
      } catch {
        // Keep friendly fallback message
      }
    }
    throw new ApiError(message, response.status);
  }

  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return (await response.text()) as unknown as T;
}
