import crypto from 'crypto';
import { env } from '../config/env.js';
function getKeyBuffer() {
    const hex = env.encryptionKey.replace(/[^a-fA-F0-9]/g, '');
    if (hex.length >= 64) {
        return Buffer.from(hex.slice(0, 64), 'hex');
    }
    return crypto.createHash('sha256').update(env.encryptionKey).digest();
}
export function encryptSensitive(plainText) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getKeyBuffer(), iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}
export function decryptSensitive(payload) {
    if (!payload)
        return '';
    const parts = payload.split(':');
    if (parts.length !== 3)
        return '';
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKeyBuffer(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataHex, 'hex')),
        decipher.final(),
    ]);
    return decrypted.toString('utf8');
}
export function maskIdNumber(rawId) {
    if (!rawId)
        return '';
    const trimmed = rawId.trim();
    if (trimmed.length <= 4)
        return trimmed;
    return `${'*'.repeat(trimmed.length - 4)}${trimmed.slice(-4)}`;
}
//# sourceMappingURL=crypto.js.map