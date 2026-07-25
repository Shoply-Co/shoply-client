import { useMutation, useQueryClient } from "@tanstack/react-query";
import { creatorRecommendationKeys } from "@/entities/creator-recommendation";
import { magazineKeys, type MagazineIssue } from "@/entities/magazine";
import { userKeys } from "@/entities/user";
import { apiRequest } from "@/shared/api/client";

export function useMagazineVisibility() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      issueId,
      visibility
    }: {
      issueId: string;
      visibility: "private" | "public";
    }) =>
      apiRequest<MagazineIssue>(`/magazines/${issueId}/visibility`, {
        method: "PUT",
        body: JSON.stringify({ visibility })
      }),
    onSuccess: (issue) => {
      queryClient.setQueryData(magazineKeys.issue(issue.id), issue);
      void queryClient.invalidateQueries({ queryKey: magazineKeys.all });
      void queryClient.invalidateQueries({ queryKey: creatorRecommendationKeys.all });
      void queryClient.invalidateQueries({
        queryKey: userKeys.publicProfile(issue.owner.userId)
      });
    }
  });
}
