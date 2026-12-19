const crypto = require('crypto');

const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const AES_KEY_BYTES = 32;

/**
 * Deriva uma chave AES-256 (32 bytes) a partir do PIN e salt usando scrypt.
 * Mantém os parâmetros padrão do Node para compatibilidade com ficheiros já encriptados.
 * @param {string|number} pin
 * @param {string} saltHex
 * @returns {Buffer}
 */
function deriveKey(pin, saltHex) {
  return crypto.scryptSync(String(pin), saltHex, AES_KEY_BYTES);
}

/**
 * Encripta um objeto JSON em repouso com AES-256-GCM.
 * @param {object} obj
 * @param {Buffer} key
 * @param {string} saltHex
 */
function encryptJSON(obj, key, saltHex) {
  if (!Buffer.isBuffer(key) || key.length !== AES_KEY_BYTES) {
    throw new Error('Chave AES-256 inválida');
  }
  const iv = crypto.randomBytes(GCM_IV_BYTES);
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
  if (!Buffer.isBuffer(key) || key.length !== AES_KEY_BYTES) {
    throw new Error('Chave AES-256 inválida');
  }
  if (
    !payload ||
    typeof payload.iv !== 'string' ||
    typeof payload.authTag !== 'string' ||
    typeof payload.data !== 'string'
  ) {
    throw new Error('Payload encriptado inválido');
  }
  const iv = Buffer.from(payload.iv, 'hex');
  const authTag = Buffer.from(payload.authTag, 'hex');
  if (iv.length !== GCM_IV_BYTES || authTag.length !== GCM_TAG_BYTES) {
    throw new Error('Metadados AES-256-GCM inválidos');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, {
    authTagLength: GCM_TAG_BYTES,
  });
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.data, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}

module.exports = { deriveKey, encryptJSON, decryptJSON };
