import { useMutation, useQueryClient } from "@tanstack/react-query";
import { magazineKeys } from "@/entities/magazine";
import { captureActionEventsQuietly } from "@/features/event-capture";
import { apiRequest } from "@/shared/api/client";
import type {
  MagazineIssue,
  UpdateMagazineRequest
} from "@/shared/api/generated/shoply";
import {
  createMagazineSection,
  deleteMagazineIssue,
  fillCustomMagazineSlot,
  updateMagazineSection
} from "@/shared/api/generated/shoply";

function syncIssue(queryClient: ReturnType<typeof useQueryClient>, issue: MagazineIssue) {
  queryClient.setQueryData(magazineKeys.issue(issue.id), issue);
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: magazineKeys.mine() }),
    queryClient.invalidateQueries({ queryKey: magazineKeys.discover() })
  ]);
}

export function useUpdateMagazine() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId, patch }: { issueId: string; patch: UpdateMagazineRequest }) =>
      apiRequest<MagazineIssue>(`/magazines/${issueId}`, {
        method: "PATCH",
        body: JSON.stringify(patch)
      }),
    onSuccess: (result) => syncIssue(queryClient, result)
  });
}

export function useAddMagazineSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ issueId, title }: { issueId: string; title?: string }) => {
      const response = await createMagazineSection(issueId, title ? { title } : {});
      if (response.status !== 200) throw new Error("magazine_section_create_failed");
      return response.data.data;
    },
    onSuccess: (result) => syncIssue(queryClient, result)
  });
}

export function useUpdateMagazineSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      issueId,
      sectionId,
      title
    }: {
      issueId: string;
      sectionId: string;
      title: string;
    }) => {
      const response = await updateMagazineSection(issueId, sectionId, { title });
      if (response.status !== 200) throw new Error("magazine_section_update_failed");
      return response.data.data;
    },
    onSuccess: (result) => syncIssue(queryClient, result)
  });
}

export function useUpdateMagazineBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId, blockId, text }: { issueId: string; blockId: string; text: string }) =>
      apiRequest<MagazineIssue>(`/magazines/${issueId}/blocks/${blockId}`, {
        method: "PATCH",
        body: JSON.stringify({ text })
      }),
    onSuccess: (result) => syncIssue(queryClient, result)
  });
}

export function useRegenerateMagazineBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId, blockId }: { issueId: string; blockId: string }) =>
      apiRequest<MagazineIssue>(`/magazines/${issueId}/blocks/${blockId}/regenerate`, {
        method: "POST"
      }),
    onSuccess: (result) => syncIssue(queryClient, result)
  });
}

export function useFillMagazineSlot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      issueId,
      slotId,
      reviewId
    }: {
      issueId: string;
      slotId: string;
      reviewId: string;
    }) => {
      const response = await fillCustomMagazineSlot(issueId, slotId, { reviewId });
      return response.data.data;
    },
    onSuccess: (result) => syncIssue(queryClient, result)
  });
}

export function usePublishMagazine() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (issueId: string) =>
      apiRequest<MagazineIssue>(`/magazines/${issueId}/publish`, { method: "POST" }),
    onSuccess: (issue) => {
      captureActionEventsQuietly([
        {
          eventType: "magazine_published",
          targetType: "magazine_issue",
          targetId: issue.id,
          sourceSurface: "magazine_editor"
        }
      ]);
      return syncIssue(queryClient, issue);
    }
  });
}

export function useDeleteMagazine() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (issueId: string) => {
      await deleteMagazineIssue(issueId);
    },
    onSuccess: (_result, issueId) => {
      queryClient.removeQueries({ queryKey: magazineKeys.issue(issueId) });
      return queryClient.invalidateQueries({ queryKey: magazineKeys.all });
    }
  });
}
