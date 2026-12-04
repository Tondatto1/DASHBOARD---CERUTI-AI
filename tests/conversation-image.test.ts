import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConversationImage } from '../src/dashboard/conversation-image.ts';

const mediaUrl = '/dashboard/team/members/550e8400-e29b-41d4-a716-446655440001/conversation-messages/550e8400-e29b-41d4-a716-446655440002/media';
const originalFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = originalFetch; });

test('loads image with bearer and selected organization, never from an external URL', async () => {
  let headers: Headers | undefined;
  globalThis.fetch = (async (_path, init) => {
    headers = new Headers(init?.headers);
    return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'content-type': 'image/png' } });
  }) as typeof fetch;
  const blob = await loadConversationImage(mediaUrl, 'token', 'org-1');
  assert.equal(blob.type, 'image/png');
  assert.equal(headers?.get('authorization'), 'Bearer token');
  assert.equal(headers?.get('x-organization-id'), 'org-1');
  await assert.rejects(loadConversationImage('https://private.example/image?token=secret', 'token', 'org-1'));
});

test('reports missing or unsupported images without rendering private response bodies', async () => {
  globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
  await assert.rejects(loadConversationImage(mediaUrl, 'token', 'org-1'), /Imagem indisponível/);
  globalThis.fetch = (async () => new Response('bad', { headers: { 'content-type': 'text/html' } })) as typeof fetch;
  await assert.rejects(loadConversationImage(mediaUrl, 'token', 'org-1'), /Imagem indisponível/);
});
