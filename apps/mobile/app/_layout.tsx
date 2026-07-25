import "react-native-gesture-handler";
import { PropsWithChildren, useCallback, useEffect, useRef } from "react";
import { Image as ExpoImage } from "expo-image";
import * as SplashScreen from "expo-splash-screen";
import * as WebBrowser from "expo-web-browser";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AlertTriangle, RotateCcw } from "lucide-react-native";
import {
  InteractionManager,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppProviders } from "@/app/providers/app-providers";
import { useSession } from "@/app/providers/session-provider";
import {
  getReviewTileMediaDescriptor,
  prefetchInitialHomeReviews,
  prefetchInitialSearchReviews,
  type ReviewSummary
} from "@/entities/review";
import { prefetchAccountOverview } from "@/entities/user";
import { useEnsureAutomaticMagazinesOnVisit } from "@/features/magazine-ensure";
import { userFacingErrorMessage } from "@/shared/api/errors";
import { queryClient } from "@/shared/api/query-client";
import { ShoplyHomeWordmark } from "@/shared/ui/brand";
import { darkTheme, lightTheme, Skeleton, useShoplyTheme } from "@shoply/design-system";

WebBrowser.maybeCompleteAuthSession();
SplashScreen.setOptions({ duration: 0, fade: false });
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const LIGHT_SPLASH_BACKGROUND_COLOR = "#FFFFFF";
const DARK_SPLASH_BACKGROUND_COLOR = "#17181D";
const MINIMUM_SPLASH_VISIBLE_MS = 1_000;
const splashVisibleSince = Date.now();

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const colorScheme = useColorScheme();
  const theme = colorScheme === "dark" ? darkTheme : lightTheme;

  return (
    <View style={[styles.errorScreen, { backgroundColor: theme.semantic.color.background }]}>
      <View style={[styles.errorIcon, { backgroundColor: theme.semantic.color.primarySoft }]}>
        <AlertTriangle size={30} color={theme.semantic.color.primary} />
      </View>
      <Text style={[styles.errorTitle, { color: theme.semantic.color.text }]}>
        필수 데이터를 불러오지 못했어요
      </Text>
      <Text style={[styles.errorBody, { color: theme.semantic.color.textMuted }]}>
        {userFacingErrorMessage(error, "잠시 후 다시 시도해주세요.")}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="다시 시도"
        onPress={() => {
          void queryClient.resetQueries();
          retry();
        }}
        style={[styles.retryButton, { backgroundColor: theme.component.button.primary.background }]}
      >
        <RotateCcw size={17} color={theme.component.button.primary.text} />
        <Text style={[styles.retryLabel, { color: theme.component.button.primary.text }]}>
          다시 시도
        </Text>
      </Pressable>
    </View>
  );
}

function RootStack() {
  const theme = useShoplyTheme();
  const { user, initializing, hasRequiredConsents, policyStateLoaded, onboardingCompleted } =
    useSession();
  const userId = user?.id;
  const appReady = !initializing;
  const splashBackgroundColor =
    theme.semantic.mode === "dark" ? DARK_SPLASH_BACKGROUND_COLOR : LIGHT_SPLASH_BACKGROUND_COLOR;
  const prefetchedInitialDataKeyRef = useRef<string | null>(null);
  const splashHiddenRef = useRef(false);
  const splashHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEnsureAutomaticMagazinesOnVisit({
    enabled:
      appReady && policyStateLoaded && hasRequiredConsents && onboardingCompleted && Boolean(user),
    userId: user?.id
  });

  const hideSplashScreen = useCallback(() => {
    if (!appReady || splashHiddenRef.current || splashHideTimerRef.current) return;

    const hide = () => {
      splashHideTimerRef.current = null;
      if (splashHiddenRef.current) return;
      splashHiddenRef.current = true;
      SplashScreen.hide();
    };
    const remainingMs = Math.max(
      0,
      MINIMUM_SPLASH_VISIBLE_MS - (Date.now() - splashVisibleSince)
    );

    if (remainingMs === 0) {
      hide();
      return;
    }

    splashHideTimerRef.current = setTimeout(hide, remainingMs);
  }, [appReady]);

  useEffect(
    () => () => {
      if (splashHideTimerRef.current) clearTimeout(splashHideTimerRef.current);
    },
    []
  );

  useEffect(() => {
    if (!appReady) return;
    if (userId && (!hasRequiredConsents || !onboardingCompleted)) return;
    const prefetchKey = userId ?? "anonymous";
    if (prefetchedInitialDataKeyRef.current === prefetchKey) return;
    prefetchedInitialDataKeyRef.current = prefetchKey;

    let cancelled = false;
    let imagePrefetchTask: ReturnType<typeof InteractionManager.runAfterInteractions> | undefined;
    void Promise.allSettled([
      prefetchInitialHomeReviews(queryClient, userId),
      prefetchInitialSearchReviews(queryClient, userId),
      userId ? prefetchAccountOverview(queryClient) : Promise.resolve(null)
    ]).then(([homeResult, searchResult]) => {
      if (cancelled) return;
      const reviews = [
        ...(homeResult.status === "fulfilled" ? homeResult.value : []),
        ...(searchResult.status === "fulfilled" ? searchResult.value : [])
      ];
      const tileImageUrls = initialTileImageUrls(reviews);
      if (!tileImageUrls.length) return;

      imagePrefetchTask = InteractionManager.runAfterInteractions(() => {
        if (!cancelled)
          void ExpoImage.prefetch(tileImageUrls, "memory-disk").catch(() => undefined);
      });
    });

    return () => {
      cancelled = true;
      imagePrefetchTask?.cancel();
    };
  }, [appReady, hasRequiredConsents, onboardingCompleted, userId]);

  if (!appReady) {
    return <StartupHomeShell backgroundColor={splashBackgroundColor} onLayout={hideSplashScreen} />;
  }

  return (
    <View
      onLayout={hideSplashScreen}
      style={[styles.rootContainer, { backgroundColor: theme.semantic.color.background }]}
    >
      <StatusBar style={theme.semantic.mode === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: theme.semantic.color.background
          }
        }}
      >
        <Stack.Screen name="index" options={{ animation: "none" }} />
        <Stack.Screen name="login" options={{ animation: "none" }} />
        <Stack.Screen name="(tabs)" options={{ animation: "none" }} />
        <Stack.Screen name="onboarding" options={{ animation: "none" }} />
        <Stack.Screen name="policies/consents" options={{ animation: "none" }} />
        <Stack.Screen
          name="review/[reviewId]"
          options={{
            animation: "fade",
            animationDuration: 220,
            contentStyle: { backgroundColor: "#000000" }
          }}
        />
        <Stack.Screen
          name="review/[reviewId]/edit"
          options={{
            animation: "slide_from_right",
            contentStyle: { backgroundColor: theme.semantic.color.background }
          }}
        />
        <Stack.Screen
          name="magazine/[issueId]/review/[reviewId]"
          options={{
            animation: "fade",
            animationDuration: 220,
            contentStyle: { backgroundColor: "#000000" }
          }}
        />
      </Stack>
    </View>
  );
}

function initialTileImageUrls(reviews: ReviewSummary[]) {
  return [
    ...new Set(
      reviews.slice(0, 8).flatMap((review) => {
        const imageUrl = getReviewTileMediaDescriptor(review).imageUrl;
        if (!imageUrl) return [];
        return [imageUrl];
      })
    )
  ];
}

function StartupHomeShell({
  backgroundColor,
  onLayout
}: {
  backgroundColor: string;
  onLayout: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View onLayout={onLayout} style={[styles.launchScreen, { backgroundColor }]}>
      <View style={[styles.launchHeader, { paddingTop: insets.top + 8 }]}>
        <ShoplyHomeWordmark />
        <View style={styles.launchChips}>
          <Skeleton height={36} width={56} radius={18} />
          <Skeleton height={36} width={56} radius={18} />
          <Skeleton height={36} width={56} radius={18} />
          <Skeleton height={36} width={70} radius={18} />
        </View>
      </View>
      <View style={styles.launchGrid}>
        {Array.from({ length: 6 }, (_, index) => (
          <View key={index} style={styles.launchTile}>
            <View style={styles.launchTileMedia}>
              <Skeleton height="100%" radius={8} />
            </View>
            <View style={styles.launchTileText}>
              <Skeleton width="78%" height={14} />
              <Skeleton width="52%" height={12} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function WebViewportShell({ children }: PropsWithChildren) {
  const theme = useShoplyTheme();

  if (Platform.OS !== "web") {
    return <>{children}</>;
  }

  return (
    <View
      style={[
        styles.webViewportOuter,
        {
          backgroundColor:
            theme.semantic.mode === "dark"
              ? theme.semantic.color.background
              : theme.semantic.color.surfaceMuted
        }
      ]}
    >
      <View
        style={[
          styles.webViewportInner,
          {
            backgroundColor: theme.semantic.color.background,
            borderColor: theme.semantic.color.border
          }
        ]}
      >
        {children}
      </View>
    </View>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <WebViewportShell>
        <RootStack />
      </WebViewportShell>
    </AppProviders>
  );
}

const styles = StyleSheet.create({
  errorBody: {
    fontSize: 15,
    lineHeight: 22,
    maxWidth: 310,
    textAlign: "center"
  },
  errorIcon: {
    alignItems: "center",
    borderRadius: 999,
    height: 58,
    justifyContent: "center",
    width: 58
  },
  errorScreen: {
    alignItems: "center",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "700",
    lineHeight: 29,
    textAlign: "center"
  },
  retryButton: {
    alignItems: "center",
    borderRadius: 12,
    flexDirection: "row",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 18
  },
  launchScreen: {
    flex: 1
  },
  launchHeader: {
    gap: 6,
    paddingBottom: 10,
    paddingHorizontal: 16
  },
  launchChips: {
    flexDirection: "row",
    gap: 8
  },
  launchGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 6
  },
  launchTile: {
    padding: 4,
    width: "50%"
  },
  launchTileMedia: {
    aspectRatio: 3 / 4,
    overflow: "hidden"
  },
  launchTileText: {
    gap: 7,
    minHeight: 53,
    paddingHorizontal: 2,
    paddingTop: 8
  },
  rootContainer: {
    flex: 1
  },
  retryLabel: {
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 21
  },
  webViewportInner: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    flex: 1,
    maxWidth: 520,
    overflow: "hidden",
    width: "100%"
  },
  webViewportOuter: {
    alignItems: "center",
    flex: 1,
    width: "100%"
  }
});
