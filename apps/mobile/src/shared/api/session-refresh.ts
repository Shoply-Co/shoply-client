import { API_BASE_URL } from "@/shared/config/constants";
import { clearTokens, readRefreshToken, saveTokens } from "@/shared/storage/secure-store";
import { fetch as expoFetch } from "expo/fetch";

export interface RefreshedSessionUser {
  id: string;
  status: string;
  primaryEmail?: string | null;
  primaryEmailMasked?: string | null;
  onboardingCompleted?: boolean;
  ageGateStatus?: string;
  createdAt?: string;
}

export interface RefreshedSession {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: RefreshedSessionUser;
}

interface ActiveRefresh {
  controller: AbortController;
  generation: number;
  promise: Promise<RefreshedSession | null>;
}

let activeRefresh: ActiveRefresh | null = null;
let sessionGeneration = 0;
let storedSessionMutationDepth = 0;
let storedSessionMutationTail: Promise<void> = Promise.resolve();

/**
 * Refreshes an expired access token once for every group of concurrent 401s.
 * The refresh request intentionally bypasses the shared API client so it cannot
 * recursively try to refresh itself.
 */
export function refreshStoredSession() {
  if (storedSessionMutationDepth > 0) {
    return Promise.resolve(null);
  }
  if (activeRefresh?.generation === sessionGeneration) {
    return activeRefresh.promise;
  }

  const controller = new AbortController();
  const generation = sessionGeneration;
  const promise = performSessionRefresh(generation, controller.signal).finally(() => {
    if (activeRefresh?.controller === controller) activeRefresh = null;
  });
  activeRefresh = { controller, generation, promise };
  return promise;
}

export function replaceStoredSessionTokens(accessToken: string, refreshToken: string) {
  return runStoredSessionMutation(() => saveTokens(accessToken, refreshToken));
}

export function clearStoredSessionTokens() {
  return runStoredSessionMutation(clearTokens);
}

async function performSessionRefresh(
  generation: number,
  signal: AbortSignal
): Promise<RefreshedSession | null> {
  const refreshToken = await readRefreshToken();
  if (!refreshToken || !sessionRefreshIsCurrent(generation, signal)) return null;

  let response: Awaited<ReturnType<typeof expoFetch>>;
  try {
    response = await expoFetch(`${API_BASE_URL}/auth/session/refresh`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ refreshToken }),
      signal
    });
  } catch {
    return null;
  }

  if (!sessionRefreshIsCurrent(generation, signal)) return null;
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      await clearTokens();
    }
    return null;
  }

  const session = await parseSession(response);
  if (!sessionRefreshIsCurrent(generation, signal)) return null;
  if (!session) {
    await clearTokens();
    return null;
  }

  await saveTokens(session.accessToken, session.refreshToken);
  return session;
}

function sessionRefreshIsCurrent(generation: number, signal: AbortSignal) {
  return !signal.aborted && generation === sessionGeneration;
}

function runStoredSessionMutation(task: () => Promise<void>) {
  const mutation = storedSessionMutationTail.then(async () => {
    storedSessionMutationDepth += 1;
    sessionGeneration += 1;
    const pendingRefresh = activeRefresh;
    activeRefresh = null;
    pendingRefresh?.controller.abort();
    try {
      await pendingRefresh?.promise.catch(() => null);
      await task();
    } finally {
      storedSessionMutationDepth -= 1;
    }
  });
  storedSessionMutationTail = mutation.catch(() => undefined);
  return mutation;
}

async function parseSession(response: Response): Promise<RefreshedSession | null> {
  try {
    const body = (await response.json()) as unknown;
    const value =
      body && typeof body === "object" && "data" in body ? (body as { data?: unknown }).data : body;
    if (!value || typeof value !== "object") return null;

    const session = value as Partial<RefreshedSession>;
    if (
      typeof session.accessToken !== "string" ||
      typeof session.refreshToken !== "string" ||
      !session.user ||
      typeof session.user.id !== "string" ||
      typeof session.user.status !== "string"
    ) {
      return null;
    }

    return {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      tokenType: "Bearer",
      expiresIn: Number(session.expiresIn ?? 0),
      user: session.user
    };
  } catch {
    return null;
  }
}
