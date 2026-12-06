import crypto from 'crypto';

function getDevTokenKey(): Buffer {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim() || 'bugflow-qa-local-dev-token-key';
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Deterministically encrypts a project ID into a tamper-proof `dev_...` token
 * using AES-256-GCM so Developer share links stay stable and cannot be
 * converted back into the QA `/p/[token]` link.
 */
export function createDevToken(projectId: string): string {
  const key = getDevTokenKey();
  const iv = crypto
    .createHmac('sha256', key)
    .update(`bugflow-iv:${projectId}`)
    .digest()
    .subarray(0, 12);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: 12 });
  const encrypted = Buffer.concat([cipher.update(projectId, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `dev_${Buffer.concat([iv, tag, encrypted]).toString('base64url')}`;
}

/**
 * Verifies and decrypts a `dev_...` token back into the underlying projectId.
 * Returns null if tampered, malformed, or not prefixed with `dev_`.
 */
export function verifyAndDecodeDevToken(devToken: string): string | null {
  if (!devToken || !devToken.startsWith('dev_')) return null;
  try {
    const raw = Buffer.from(devToken.slice(4), 'base64url');
    if (raw.length <= 24) return null;

    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 24);
    const ciphertext = raw.subarray(24);

    const key = getDevTokenKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, {
      authTagLength: 12,
    });
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const projectId = decrypted.toString('utf8').trim();
    return projectId || null;
  } catch {
    return null;
  }
}
