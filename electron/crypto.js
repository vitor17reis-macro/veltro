const crypto = require('crypto');

/**
 * Deriva uma chave AES-256 (32 bytes) a partir do PIN e salt usando scrypt.
 * @param {string|number} pin
 * @param {string} saltHex
 * @returns {Buffer}
 */
function deriveKey(pin, saltHex) {
  return crypto.scryptSync(String(pin), saltHex, 32);
}

/**
 * Encripta um objeto JSON em repouso com AES-256-GCM.
 * @param {object} obj
 * @param {Buffer} key
 * @param {string} saltHex
 */
function encryptJSON(obj, key, saltHex) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const json = JSON.stringify(obj);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    __encrypted: true,
    salt: saltHex,
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    data: encrypted.toString('base64'),
    authPinHash: obj?.seguranca?.pinHash || null,
    authPinSalt: obj?.seguranca?.salt || null,
  };
}

/**
 * Desencripta um payload AES-256-GCM e devolve o objeto JSON original.
 * @param {{ iv: string, authTag: string, data: string }} payload
 * @param {Buffer} key
 */
function decryptJSON(payload, key) {
  const iv = Buffer.from(payload.iv, 'hex');
  const authTag = Buffer.from(payload.authTag, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.data, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}

module.exports = { deriveKey, encryptJSON, decryptJSON };
