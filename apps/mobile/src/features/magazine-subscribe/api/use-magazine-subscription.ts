import { useMutation, useQueryClient } from "@tanstack/react-query";
import { magazineKeys } from "@/entities/magazine";
import { creatorRecommendationKeys } from "@/entities/creator-recommendation";
import { userKeys } from "@/entities/user";
import { captureActionEventsQuietly } from "@/features/event-capture";
import { apiRequest } from "@/shared/api/client";

export function useMagazineSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      seriesId,
      subscribed
    }: {
      seriesId: string;
      subscribed: boolean;
      sourceSurface?: string;
    }) =>
      apiRequest<void>(`/magazine-subscriptions/${seriesId}`, {
        method: subscribed ? "DELETE" : "PUT"
      }),
    onSuccess: (_data, variables) => {
      captureActionEventsQuietly([
        {
          eventType: variables.subscribed ? "magazine_unsubscribed" : "magazine_subscribed",
          targetType: "magazine_series",
          targetId: variables.seriesId,
          sourceSurface: variables.sourceSurface ?? "magazine_detail"
        }
      ]);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: magazineKeys.all }),
        queryClient.invalidateQueries({ queryKey: creatorRecommendationKeys.all }),
        queryClient.invalidateQueries({ queryKey: userKeys.picks })
      ]);
    }
  });
}
