const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field?: string; message?: string }>;
  };
  detail?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Cannot reach the QuantLab FastAPI backend. Ensure uvicorn is running.");
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code = "HTTP_ERROR";
    try {
      const parsed = (await response.json()) as ApiErrorBody;
      if (parsed.error?.message) {
        message = parsed.error.message;
        code = parsed.error.code ?? code;
        if (parsed.error.details && parsed.error.details.length > 0) {
          const detailText = parsed.error.details
            .map((d) => (d.field ? `${d.field}: ${d.message}` : d.message))
            .filter(Boolean)
            .join("; ");
          if (detailText) {
            message = `${message} (${detailText})`;
          }
        }
      } else if (parsed.detail) {
        message = parsed.detail;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(response.status, code, message);
  }

  return (await response.json()) as T;
}
