import type * as ImagePicker from "expo-image-picker";
import { apiRequest } from "@/shared/api/client";
import { appendMultipartFile } from "@/shared/api/multipart-file";
import { resolveProfileImageUploadMetadata } from "../lib/profile-image-metadata";

export interface ProfileImageUploadInput {
  file?: ImagePicker.ImagePickerAsset["file"] | null;
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}

interface ProfileImageUploadResult {
  publicUrl: string;
}

export async function uploadProfileImage(image: ProfileImageUploadInput) {
  const formData = new FormData();
  const { fileName, mimeType } = resolveProfileImageUploadMetadata({
    ...image,
    fallbackFileName: image.file?.name
  });

  await appendMultipartFile(formData, "file", {
    uri: image.uri,
    file: image.file,
    fileName,
    mimeType
  });
  formData.append("fileName", fileName);

  const result = await apiRequest<ProfileImageUploadResult>("/uploads/profile-images", {
    method: "POST",
    body: formData as RequestInit["body"]
  });
  if (!result.publicUrl) throw new Error("프로필 이미지 업로드 주소를 받지 못했어요.");
  return result;
}
