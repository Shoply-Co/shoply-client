import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { router } from "expo-router";
import { apiRequest } from "@/shared/api/client";
import { queryClient } from "@/shared/api/query-client";
import {
  clearStoredSessionTokens,
  refreshStoredSession,
  replaceStoredSessionTokens
} from "@/shared/api/session-refresh";
import { readAccessToken, readRefreshToken } from "@/shared/storage/secure-store";
import { OAUTH_REDIRECT_URI } from "@/shared/config/constants";
import { fetchPolicyConsentState } from "@/entities/policy";
import {
  clearSessionBootstrap,
  readSessionBootstrap,
  saveSessionBootstrap
} from "@/entities/session";

interface SessionUser {
  id: string;
  status: string;
  primaryEmail?: string | null;
  primaryEmailMasked?: string | null;
  onboardingCompleted?: boolean;
  ageGateStatus?: string;
  createdAt?: string;
}

interface AuthSession {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: SessionUser;
}

export interface DeactivatedAccountChallenge {
  requiresReactivation: true;
  reactivationToken: string;
  user: {
    id: string;
    status: "deactivated";
    primaryEmailMasked?: string | null;
    deactivatedAt?: string | null;
    deactivationEndsAt?: string | null;
  };
}

export type AuthCompletionResult =
  | { status: "authenticated" }
  | { status: "reactivation_required"; challenge: DeactivatedAccountChallenge };

type AuthCompletion = AuthSession | DeactivatedAccountChallenge;

interface SessionContextValue {
  user: SessionUser | null;
  initializing: boolean;
  hasRequiredConsents: boolean;
  policyStateLoaded: boolean;
  onboardingCompleted: boolean;
  markOnboardingCompleted: () => void;
  completeOAuth: (
    provider: string,
    authorizationCode: string,
    state?: string,
    codeVerifier?: string,
    redirectUri?: string,
    identityToken?: string
  ) => Promise<AuthCompletionResult>;
  completeOAuthHandoff: (handoffCode: string) => Promise<AuthCompletionResult>;
  reactivateDeactivatedAccount: (reactivationToken: string) => Promise<void>;
  refreshSessionState: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);
const handoffCompletions = new Map<string, Promise<AuthCompletionResult>>();
const consumedHandoffCodes = new Set<string>();

export function SessionProvider({ children }: PropsWithChildren) {
  const [initialBootstrap] = useState(readSessionBootstrap);
  const [user, setUser] = useState<SessionUser | null>(initialBootstrap?.user ?? null);
  const [initializing, setInitializing] = useState(!initialBootstrap);
  const [hasRequiredConsents, setHasRequiredConsents] = useState(
    initialBootstrap?.hasRequiredConsents ?? false
  );
  const [policyStateLoaded, setPolicyStateLoaded] = useState(Boolean(initialBootstrap));

  const loadSessionState = useCallback(
    async (sessionUser?: SessionUser, options: { preserveCachedPolicyState?: boolean } = {}) => {
      if (!options.preserveCachedPolicyState) setPolicyStateLoaded(false);

      const userRequest =
        typeof sessionUser?.onboardingCompleted === "boolean"
          ? Promise.resolve(sessionUser)
          : apiRequest<SessionUser>("/users/me");
      const [meResult, policyResult] = await Promise.allSettled([
        userRequest,
        fetchPolicyConsentState()
      ]);
      const nextUser =
        meResult.status === "fulfilled" ? { ...sessionUser, ...meResult.value } : sessionUser;

      if (!nextUser) {
        throw meResult.status === "rejected" ? meResult.reason : new Error("session_user_missing");
      }

      setUser(nextUser);

      if (policyResult.status === "fulfilled") {
        setHasRequiredConsents(policyResult.value.hasRequiredConsents);
        if (typeof nextUser.onboardingCompleted === "boolean") {
          saveSessionBootstrap(
            {
              id: nextUser.id,
              status: nextUser.status,
              onboardingCompleted: nextUser.onboardingCompleted
            },
            policyResult.value.hasRequiredConsents
          );
        }
      } else if (!options.preserveCachedPolicyState) {
        setHasRequiredConsents(false);
      }
      setPolicyStateLoaded(true);
    },
    []
  );

  useEffect(() => {
    let mounted = true;

    async function restore() {
      try {
        const refreshToken = await readRefreshToken();

        if (!mounted) return;

        if (refreshToken) {
          const session = await refreshStoredSession();
          if (!session) throw new Error("session_refresh_failed");
          if (mounted) {
            const canUseBootstrap = initialBootstrap?.user.id === session.user.id;
            const restoredUser = canUseBootstrap
              ? {
                  ...session.user,
                  onboardingCompleted:
                    Boolean(session.user.onboardingCompleted) ||
                    initialBootstrap.user.onboardingCompleted
                }
              : session.user;
            setUser(restoredUser);
            if (!canUseBootstrap) {
              setHasRequiredConsents(false);
              setPolicyStateLoaded(false);
            }
            await loadSessionState(restoredUser, {
              preserveCachedPolicyState: canUseBootstrap
            });
          }
        } else {
          clearSessionBootstrap();
          setUser(null);
          setHasRequiredConsents(false);
          setPolicyStateLoaded(true);
        }
      } catch {
        await clearStoredSessionTokens();
        clearSessionBootstrap();
        if (!mounted) return;
        setUser(null);
        setHasRequiredConsents(false);
        setPolicyStateLoaded(true);
      } finally {
        if (mounted) setInitializing(false);
      }
    }

    void restore();

    return () => {
      mounted = false;
    };
  }, [initialBootstrap, loadSessionState]);

  const refreshSessionState = useCallback(async () => {
    const token = await readAccessToken();
    if (!token) {
      clearSessionBootstrap();
      setUser(null);
      setHasRequiredConsents(false);
      setPolicyStateLoaded(true);
      return;
    }
    await loadSessionState(user ?? undefined);
  }, [loadSessionState, user]);

  const persistSession = useCallback(
    async (session: AuthSession) => {
      await replaceStoredSessionTokens(session.accessToken, session.refreshToken);
      setUser(session.user);
      await loadSessionState(session.user);
    },
    [loadSessionState]
  );

  const handleAuthCompletion = useCallback(
    async (completion: AuthCompletion): Promise<AuthCompletionResult> => {
      if (isDeactivatedAccountChallenge(completion)) {
        return { status: "reactivation_required", challenge: completion };
      }

      await persistSession(completion);
      return { status: "authenticated" };
    },
    [persistSession]
  );

  const clearLocalSession = useCallback(async () => {
    await clearStoredSessionTokens();
    clearSessionBootstrap();
    queryClient.clear();
    setUser(null);
    setHasRequiredConsents(false);
    setPolicyStateLoaded(true);
  }, []);

  const markOnboardingCompleted = useCallback(() => {
    setUser((currentUser) => {
      if (!currentUser) return currentUser;
      const completedUser = { ...currentUser, onboardingCompleted: true };
      saveSessionBootstrap(
        {
          id: completedUser.id,
          status: completedUser.status,
          onboardingCompleted: true
        },
        hasRequiredConsents
      );
      return completedUser;
    });
  }, [hasRequiredConsents]);

  const completeOAuth = useCallback(
    async (
      provider: string,
      authorizationCode: string,
      state?: string,
      codeVerifier?: string,
      redirectUri: string = OAUTH_REDIRECT_URI,
      identityToken?: string
    ) => {
      const completion = await apiRequest<AuthCompletion>(`/auth/oauth/${provider}/callback`, {
        method: "POST",
        auth: false,
        body: JSON.stringify({
          authorizationCode,
          redirectUri,
          codeVerifier,
          state,
          identityToken
        })
      });
      return handleAuthCompletion(completion);
    },
    [handleAuthCompletion]
  );

  const completeOAuthHandoff = useCallback(
    async (handoffCode: string) => {
      if (consumedHandoffCodes.has(handoffCode)) return { status: "authenticated" } as const;

      const existing = handoffCompletions.get(handoffCode);
      if (existing) {
        return existing;
      }

      const completion = apiRequest<AuthCompletion>("/auth/oauth/session-handoff", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ handoffCode })
      })
        .then(async (authCompletion) => {
          const result = await handleAuthCompletion(authCompletion);
          consumedHandoffCodes.add(handoffCode);
          return result;
        })
        .finally(() => {
          handoffCompletions.delete(handoffCode);
        });

      handoffCompletions.set(handoffCode, completion);
      return completion;
    },
    [handleAuthCompletion]
  );

  const reactivateDeactivatedAccount = useCallback(
    async (reactivationToken: string) => {
      const session = await apiRequest<AuthSession>("/auth/account/reactivation", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ reactivationToken })
      });
      await persistSession(session);
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    const refreshToken = await readRefreshToken();
    if (refreshToken) {
      try {
        await apiRequest<void>("/auth/session", {
          method: "DELETE",
          body: JSON.stringify({ refreshToken })
        });
      } catch {
        // Local cleanup must still happen when the backend is unavailable.
      }
    }
    await clearLocalSession();
    router.replace("/login");
  }, [clearLocalSession]);

  const value = useMemo(
    () => ({
      user,
      initializing,
      hasRequiredConsents,
      policyStateLoaded,
      onboardingCompleted: Boolean(user?.onboardingCompleted),
      markOnboardingCompleted,
      completeOAuth,
      completeOAuthHandoff,
      reactivateDeactivatedAccount,
      refreshSessionState,
      logout
    }),
    [
      user,
      initializing,
      hasRequiredConsents,
      policyStateLoaded,
      markOnboardingCompleted,
      completeOAuth,
      completeOAuthHandoff,
      reactivateDeactivatedAccount,
      refreshSessionState,
      logout
    ]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside SessionProvider");
  return context;
}

function isDeactivatedAccountChallenge(
  value: AuthCompletion
): value is DeactivatedAccountChallenge {
  return Boolean(value && "requiresReactivation" in value && value.requiresReactivation);
}
