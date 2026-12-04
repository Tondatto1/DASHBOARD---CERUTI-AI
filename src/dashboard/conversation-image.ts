const MEDIA_PATH = /^\/dashboard\/team\/members\/[0-9a-f-]{36}\/conversation-messages\/[0-9a-f-]{36}\/media$/i;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export async function loadConversationImage(
  mediaUrl: string,
  accessToken: string,
  organizationId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  if (!MEDIA_PATH.test(mediaUrl) || !accessToken || !organizationId) {
    throw new Error('Imagem indisponível.');
  }
  const response = await fetch(mediaUrl, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      'x-organization-id': organizationId,
      accept: 'image/jpeg,image/png,image/webp',
    },
    credentials: 'include',
    cache: 'no-store',
    redirect: 'error',
    mode: 'same-origin',
    signal,
  });
  const mimeType = response.headers.get('content-type')?.split(';', 1)[0].toLowerCase() ?? '';
  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  if (!response.ok || !IMAGE_TYPES.has(mimeType)
    || (declaredLength > 0 && declaredLength > MAX_IMAGE_BYTES)) {
    throw new Error('Imagem indisponível.');
  }
  const blob = await response.blob();
  if (blob.size === 0 || blob.size > MAX_IMAGE_BYTES) throw new Error('Imagem indisponível.');
  return blob;
}
