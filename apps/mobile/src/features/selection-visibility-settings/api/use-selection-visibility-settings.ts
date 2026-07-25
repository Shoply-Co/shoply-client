import { useMutation, useQueryClient } from "@tanstack/react-query";
import { accountOverviewQueryKey, updateMyProfile, userKeys } from "@/entities/user";
import { magazineKeys } from "@/entities/magazine";
import type { SelectionVisibilitySettings } from "@/shared/api/generated/shoply";

export function useSelectionVisibilitySettings(userId?: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (selectionVisibility: SelectionVisibilitySettings) =>
      updateMyProfile({ selectionVisibility }),
    onSuccess: (profile) => {
      void queryClient.invalidateQueries({ queryKey: accountOverviewQueryKey });
      void queryClient.invalidateQueries({ queryKey: magazineKeys.all });
      if (userId) {
        queryClient.setQueryData(userKeys.publicProfile(userId), profile);
        void queryClient.invalidateQueries({ queryKey: magazineKeys.profile(userId) });
      }
    }
  });
}
