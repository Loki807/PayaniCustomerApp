import { toApiError, type DocumentResponse, type DocumentSubject, type DocumentType } from '@payani/api';
import { i18next } from '@payani/i18n';

import { api } from './api';

/** A file picked on the phone: a camera photo, a gallery image or a PDF. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number | null;
}

export interface UploadDocument {
  subject: DocumentSubject;
  subjectId: string;
  documentType: DocumentType;
  documentNumber?: string;
  /** yyyy-MM-dd */
  expiresOn?: string;
  file: PickedFile;
}

export const maxUploadBytes = 10 * 1024 * 1024;
export const acceptedMimeTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;

/** Why a picked file cannot be sent, or null when it can. */
export function fileProblem(file: PickedFile): 'type' | 'size' | null {
  if (!acceptedMimeTypes.includes(file.mimeType as (typeof acceptedMimeTypes)[number])) {
    return 'type';
  }
  return file.size != null && file.size > maxUploadBytes ? 'size' : null;
}

/** The multipart form the Fleet Service reads (React Native sends { uri, name, type } as the file part). */
export function uploadForm(upload: UploadDocument): FormData {
  const form = new FormData();
  form.append('subject', String(upload.subject));
  form.append('subjectId', upload.subjectId);
  form.append('documentType', String(upload.documentType));
  if (upload.documentNumber?.trim()) {
    form.append('documentNumber', upload.documentNumber.trim());
  }
  if (upload.expiresOn) {
    form.append('expiresOn', upload.expiresOn);
  }
  form.append('file', {
    uri: upload.file.uri,
    name: upload.file.name,
    type: upload.file.mimeType,
  } as unknown as Blob);
  return form;
}

/**
 * Uploads a document with a plain fetch: openapi-fetch would serialise the form itself, and the phone's file must
 * go as a { uri } part. The access token is refreshed first when it is about to expire.
 */
export async function uploadDocument(upload: UploadDocument): Promise<DocumentResponse> {
  const token = await api.accessToken();
  const response = await fetch(`${api.baseUrl}/api/fleet/documents`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Language': i18next.language || 'en',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: uploadForm(upload),
  });
  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    throw toApiError(response.status, body);
  }
  return body as DocumentResponse;
}
