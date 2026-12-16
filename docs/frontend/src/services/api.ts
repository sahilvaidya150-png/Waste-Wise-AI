const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();

export const API_BASE_URL = (configuredBaseUrl || "http://127.0.0.1:8000").replace(
  /\/+$/,
  "",
);

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (
    csrfToken &&
    ["POST", "PUT", "PATCH", "DELETE"].includes(method) &&
    !path.endsWith("/auth/login")
  ) {
    headers.set("X-CSRF-Token", csrfToken);
  }
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: "include",
      headers,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(
      `Could not connect to the WasteWise AI API at ${API_BASE_URL}. Check that the backend is running and the API URL is correct.`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new ApiError(
      response.ok
        ? "The API returned an invalid JSON response."
        : `The API returned HTTP ${response.status} with an invalid response body.`,
      response.status,
    );
  }

  if (!response.ok) {
    if (response.status === 401 && !path.includes("/api/v1/auth/")) {
      window.dispatchEvent(new CustomEvent("wastewise:session-expired"));
    }
    const detail =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? (payload as { detail: unknown }).detail
        : undefined;
    const validationMessages = Array.isArray(detail)
      ? detail
          .map((item) => {
            if (typeof item !== "object" || item === null || !("msg" in item)) return null;
            const location =
              "loc" in item && Array.isArray(item.loc) ? `${item.loc.join(".")}: ` : "";
            return `${location}${String(item.msg)}`;
          })
          .filter((message): message is string => message !== null)
          .join("; ")
      : "";
    const message = typeof detail === "string"
      ? detail
      : validationMessages || `The API request failed with HTTP ${response.status}.`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export type BackendHealth = {
  status: string;
};

export type ModelArtifactStatus = {
  artifact_available: boolean;
  loaded: boolean;
};

export type ModelsHealth = {
  status: string;
  models: {
    demand_forecast: ModelArtifactStatus;
    expiry_risk: ModelArtifactStatus;
  };
};

export function getBackendHealth(): Promise<BackendHealth> {
  return requestJson<BackendHealth>("/health");
}

export function getModelsHealth(): Promise<ModelsHealth> {
  return requestJson<ModelsHealth>("/api/v1/health/models");
}