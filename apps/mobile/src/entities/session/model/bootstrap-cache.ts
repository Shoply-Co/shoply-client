import { createMMKV } from "react-native-mmkv";

const sessionBootstrapStorage = createMMKV({ id: "shoply-session-bootstrap" });
const SESSION_BOOTSTRAP_KEY = "session-bootstrap-v1";

// Navigation-only snapshot. Tokens and contact details remain in SecureStore/server state.
export interface SessionBootstrapUser {
  id: string;
  status: string;
  onboardingCompleted: boolean;
}

export interface SessionBootstrap {
  user: SessionBootstrapUser;
  hasRequiredConsents: boolean;
}

export function readSessionBootstrap(): SessionBootstrap | null {
  const stored = sessionBootstrapStorage.getString(SESSION_BOOTSTRAP_KEY);
  if (!stored) return null;

  try {
    const parsed = JSON.parse(stored) as Partial<SessionBootstrap>;
    if (
      !parsed.user ||
      typeof parsed.user.id !== "string" ||
      typeof parsed.user.status !== "string" ||
      typeof parsed.user.onboardingCompleted !== "boolean" ||
      typeof parsed.hasRequiredConsents !== "boolean"
    ) {
      clearSessionBootstrap();
      return null;
    }

    return {
      user: {
        id: parsed.user.id,
        status: parsed.user.status,
        onboardingCompleted: parsed.user.onboardingCompleted
      },
      hasRequiredConsents: parsed.hasRequiredConsents
    };
  } catch {
    clearSessionBootstrap();
    return null;
  }
}

export function saveSessionBootstrap(user: SessionBootstrapUser, hasRequiredConsents: boolean) {
  const bootstrap: SessionBootstrap = {
    user: {
      id: user.id,
      status: user.status,
      onboardingCompleted: user.onboardingCompleted
    },
    hasRequiredConsents
  };

  sessionBootstrapStorage.set(SESSION_BOOTSTRAP_KEY, JSON.stringify(bootstrap));
}

export function clearSessionBootstrap() {
  sessionBootstrapStorage.remove(SESSION_BOOTSTRAP_KEY);
}
