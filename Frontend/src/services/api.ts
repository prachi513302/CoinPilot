import axios from "axios";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api"
).replace(/\/$/, "");

export function extractApiErrorMessage(
  error: unknown,
  fallbackMessage: string
): string {
  if (axios.isAxiosError(error)) {
    const serverMessage = (
      error.response?.data as { message?: string } | undefined
    )?.message;
    return serverMessage || fallbackMessage;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallbackMessage;
}

function handleUnauthorizedResponse(): void {
  if (localStorage.getItem("token")) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new CustomEvent("coinpilot:unauthorized"));
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      handleUnauthorizedResponse();
    }
    return Promise.reject(error);
  }
);

export function getRequiredAuthHeaders(
  authMessage = "Please sign in to continue."
): Record<string, string> {
  const token = localStorage.getItem("token");
  if (!token) {
    throw new Error(authMessage);
  }
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean; fallbackError?: string } = {}
): Promise<T> {
  const {
    requireAuth = true,
    fallbackError = "Request failed.",
    headers,
    ...rest
  } = options;

  const authHeaders = requireAuth
    ? getRequiredAuthHeaders()
    : { "Content-Type": "application/json" };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      ...authHeaders,
      ...(headers as Record<string, string> | undefined),
    },
  });

  if (response.status === 401 && requireAuth) {
    handleUnauthorizedResponse();
  }

  const result = (await response.json()) as T & {
    success?: boolean;
    message?: string;
  };

  if (!response.ok || result.success === false) {
    throw new Error(result.message || fallbackError);
  }

  return result;
}

export default API_BASE_URL;