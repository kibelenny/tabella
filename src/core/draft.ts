import { emptyRequest, type ApiRequest } from './request';

/** A copy that can go into storage. Files can't, so only their names are kept. */
export function toStored(request: ApiRequest): ApiRequest {
  if (request.body.type !== 'form-data') return request;
  const fields = request.body.fields.map(({ file, ...row }) => ({ ...row, ...(file && { fileName: file.name }) }));
  return { ...request, body: { type: 'form-data', fields } };
}

export const saveDraft = (request: ApiRequest) => chrome.storage.local.set({ draft: toStored(request) });

export async function loadDraft(): Promise<ApiRequest> {
  const { draft } = await chrome.storage.local.get('draft');
  return { ...emptyRequest(), ...(draft as ApiRequest | undefined) };
}
