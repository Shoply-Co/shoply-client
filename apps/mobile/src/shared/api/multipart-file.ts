import { API_BASE_URL } from "@/shared/config/constants";
import { readAccessToken } from "@/shared/storage/secure-store";
import { File as ExpoFile, UploadType } from "expo-file-system";
import { Platform } from "react-native";
import { apiRequest, type ApiEnvelope } from "./client";
import { createApiErrorFromResponse, createNetworkError } from "./errors";
import { refreshStoredSession } from "./session-refresh";

export interface MultipartFileInput {
  uri: string;
  file?: Blob | null;
  fileName: string;
  mimeType?: string | null;
  maxBytes?: number;
}

export interface MultipartUploadInput extends MultipartFileInput {
  fieldName?: string;
  fields?: Record<string, string | number | null | undefined>;
}

/**
 * Uploads a local file without buffering the full video in JavaScript on iOS/Android.
 * Expo's native upload task streams Android content/file URIs and creates the iOS
 * multipart body from the local file in chunks. Web keeps the standard FormData path.
 */
export async function uploadMultipartFile<T>(path: string, input: MultipartUploadInput) {
  if (Platform.OS === "web") {
    const formData = new FormData();
    appendMultipartFields(formData, input.fields);
    await appendMultipartFile(formData, input.fieldName ?? "file", input);
    return apiRequest<T>(path, {
      method: "POST",
      body: formData as RequestInit["body"]
    });
  }

  const file = readableNativeFile(input.uri, input.maxBytes);
  return uploadNativeMultipart<T>(file, path, input);
}

async function uploadNativeMultipart<T>(
  file: ExpoFile,
  path: string,
  input: MultipartUploadInput,
  allowAuthRefresh = true
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = await readAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let result: Awaited<ReturnType<ExpoFile["upload"]>>;
  try {
    result = await file.upload(`${API_BASE_URL}${path}`, {
      httpMethod: "POST",
      uploadType: UploadType.MULTIPART,
      fieldName: input.fieldName ?? "file",
      mimeType: input.mimeType ?? undefined,
      parameters: multipartParameters(input.fields),
      headers,
      sessionType: "foreground"
    });
  } catch (error) {
    throw createNetworkError(error);
  }

  const body = parseUploadBody(result.body);
  if (allowAuthRefresh && result.status === 401) {
    const refreshedSession = await refreshStoredSession();
    if (refreshedSession) {
      return uploadNativeMultipart<T>(file, path, input, false);
    }
  }
  if (result.status < 200 || result.status >= 300) {
    throw createApiErrorFromResponse(result.status, body);
  }
  return unwrapUploadEnvelope<T>(body);
}

export async function appendMultipartFile(
  formData: FormData,
  fieldName: string,
  input: MultipartFileInput
) {
  if (Platform.OS === "web") {
    const blob = input.file ?? (await readWebBlob(input.uri));
    ensureFileWithinLimit(blob.size, input.maxBytes);
    const typedBlob =
      input.mimeType && normalizeMimeType(blob.type) !== normalizeMimeType(input.mimeType)
        ? blob.slice(0, blob.size, input.mimeType)
        : blob;
    const append = formData.append as unknown as (
      name: string,
      value: Blob,
      fileName?: string
    ) => void;
    append.call(formData, fieldName, typedBlob, input.fileName);
    return;
  }

  const file = readableNativeFile(input.uri, input.maxBytes);

  // Expo 57's fetch serializes Blob-compatible File instances. The old
  // React Native `{ uri, name, type }` object is rejected before a request is sent.
  formData.append(fieldName, file as unknown as Blob);
}

function readableNativeFile(uri: string, maxBytes?: number) {
  const file = new ExpoFile(uri);
  if (!file.exists || file.size <= 0) {
    throw new Error("선택한 파일을 읽지 못했어요. 파일을 다시 선택해주세요.");
  }
  ensureFileWithinLimit(file.size, maxBytes);
  return file;
}

function ensureFileWithinLimit(size: number, maxBytes?: number) {
  if (!maxBytes || size <= maxBytes) return;
  const maxMegabytes = Math.max(1, Math.floor(maxBytes / 1024 / 1024));
  throw new Error(`파일 용량이 너무 커요. ${maxMegabytes}MB 이하 파일을 선택해주세요.`);
}

function appendMultipartFields(formData: FormData, fields: MultipartUploadInput["fields"]) {
  for (const [name, value] of Object.entries(fields ?? {})) {
    if (value !== undefined && value !== null) {
      formData.append(name, String(value));
    }
  }
}

function multipartParameters(fields: MultipartUploadInput["fields"]) {
  return Object.fromEntries(
    Object.entries(fields ?? {})
      .filter((entry): entry is [string, string | number] => {
        const value = entry[1];
        return value !== undefined && value !== null;
      })
      .map(([name, value]) => [name, String(value)])
  );
}

function parseUploadBody(body: string) {
  if (!body.trim()) return null;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

function unwrapUploadEnvelope<T>(body: unknown) {
  if (body && typeof body === "object" && "data" in body) {
    return (body as ApiEnvelope<T>).data;
  }
  return body as T;
}

async function readWebBlob(uri: string) {
  try {
    const response = await fetch(uri);
    if (!response.ok) throw new Error(`Failed to read local file (${response.status})`);
    return await response.blob();
  } catch {
    throw new Error("선택한 파일을 읽지 못했어요. 파일을 다시 선택해주세요.");
  }
}

function normalizeMimeType(value?: string | null) {
  return value?.split(";", 1)[0]?.trim().toLowerCase() || null;
}
