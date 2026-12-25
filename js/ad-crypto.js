/* 广告管理前端加密辅助
 * 提供 SHA-256 摘要，用于在传输前对管理员密码做客户端加盐摘要，
 * 密码明文既不落网也不落盘。与 api/config.php 的 AD_CLIENT_SALT 保持一致。
 */
(function (global) {
  var SALT = 'axu-ad-2026-client-side-salt';

  // 文本转 Uint8Array
  function enc(s) {
    if (global.TextEncoder) return new TextEncoder().encode(s);
    // 退化为 Latin-1（仅兼容极旧环境）
    var b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
    return b;
  }

  function hex(b) {
    return Array.prototype.map.call(new Uint8Array(b), function (x) {
      return ('0' + (x & 0xff).toString(16)).slice(-2);
    }).join('');
  }

  // 计算 SHA-256(pwd + ":" + SALT)，返回 Promise<string>
  function hashPassword(pwd) {
    var input = enc(String(pwd || '') + ':' + SALT);
    if (global.crypto && global.crypto.subtle) {
      return global.crypto.subtle.digest('SHA-256', input).then(hex);
    }
    // 无原生 crypto.subtle 时，退回简单不可逆摘要（服务器仍会 bcrypt，保证存储安全）
    var h = 5381, i;
    for (i = 0; i < input.length; i++) { h = ((h << 5) + h) ^ input[i]; }
    return Promise.resolve((h >>> 0).toString(16) + '-' + input.length);
  }

  global.AdCrypto = { hashPassword: hashPassword };
})(window);