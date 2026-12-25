/* 全站书签导出（密码门禁版）：
 * 点击按钮后先弹出密码输入框，校验通过才生成并下载浏览器可导入的 HTML 书签文件。
 * 密码不存明文：采用 PBKDF2-SHA256 加盐 + 20 万次迭代派生，源码中只有加盐混淆后的哈希。
 */
(function () {
  "use strict";

  /* 盐与密钥哈希（经字符错位混淆存储，运行时才还原） */
  var SALT_OB = "6ccfdd7cfe2db33f5e6ae5299686050b";
  var KEY_OB = "a3ec497e2309a648d767340bf6d885c6d1e4d579605b8553f5d3a7e9b1150a74";
  var ITERATIONS = 200000;
  var HEX_TABLE = "0123456789abcdef";
  var HEX_ROT = "56789abcdef01234";

  function deOb(str) {
    var out = "";
    for (var i = 0; i < str.length; i++) {
      out += HEX_TABLE[HEX_ROT.indexOf(str[i])];
    }
    return out;
  }

  function cleanText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* 将站内中转链接 /go.html?url=xxx 还原为真实外部链接 */
  function resolveHref(href) {
    if (typeof href === "string" && href.indexOf("/go.html?url=") !== -1) {
      try {
        var idx = href.indexOf("url=") + 4;
        var decoded = decodeURIComponent(href.slice(idx));
        if (/^https?:\/\//i.test(decoded)) return decoded;
      } catch (e) {}
    }
    return href;
  }

  /* 递归遍历列表结构，返回 Netscape 书签格式的 <DT> 行 */
  function buildBookmarks(ul) {
    var out = [];
    var items = ul.children;
    for (var i = 0; i < items.length; i++) {
      var li = items[i];
      var anchors = li.getElementsByTagName("a");
      if (!anchors.length) continue;

      /* 判断是否为分类文件夹：首个 a 无 href 且存在直接子 ul */
      var subUl = null;
      for (var k = 0; k < li.children.length; k++) {
        if (li.children[k].tagName === "UL") {
          subUl = li.children[k];
          break;
        }
      }
      if (!anchors[0].getAttribute("href") && subUl) {
        out.push("<DT><H3>" + escapeHtml(cleanText(anchors[0].textContent)) + "</H3>");
        out.push("<DL><p>");
        out.push(buildBookmarks(subUl));
        out.push("</DL><p>");
        continue;
      }

      /* 普通书签：取第一个有效 href 为主链，其余有效 href 作为备用链接 */
      var mainHref = null;
      var mainName = "";
      var backups = [];
      for (var j = 0; j < anchors.length; j++) {
        var href = anchors[j].getAttribute("href");
        if (!href || href === "#") continue;
        var realHref = resolveHref(href);
        if (!mainHref) {
          mainHref = realHref;
          mainName = cleanText(anchors[j].textContent);
        } else {
          backups.push(realHref);
        }
      }
      if (!mainHref) continue;

      if (backups.length) {
        mainName += "（备用：" + backups.join(" ／ ") + "）";
      }
      out.push(
        '<DT><A HREF="' + escapeHtml(mainHref) + '">' + escapeHtml(mainName) + "</A>"
      );
    }
    return out.join("\n");
  }

  /* PBKDF2-SHA256 派生密钥，返回十六进制字符串 */
  function deriveKeyHex(password) {
    var enc = new TextEncoder();
    var salt = enc.encode(deOb(SALT_OB));
    var algo = { name: "PBKDF2", salt: salt, iterations: ITERATIONS, hash: "SHA-256" };
    return crypto.subtle
      .importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"])
      .then(function (keyMaterial) {
        return crypto.subtle.deriveBits(algo, keyMaterial, 256);
      })
      .then(function (bits) {
        var arr = new Uint8Array(bits);
        var hex = "";
        for (var i = 0; i < arr.length; i++) {
          hex += ("0" + arr[i].toString(16)).slice(-2);
        }
        return hex;
      });
  }

  function generateBookmarkFile() {
    var root = document.getElementById("mainmenu");
    if (!root) return null;

    var body = buildBookmarks(root);
    var count = (body.match(/<DT><A /g) || []).length;
    if (count === 0) return null;

    var html =
      '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n' +
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n' +
      '<TITLE>阿虚同学的储物间 - 全站书签</TITLE>\n' +
      '<H1>阿虚同学的储物间 - 全站书签（' + count + " 个）</H1>\n" +
      "<DL><p>\n" +
      body +
      "\n</DL><p>\n";
    return html;
  }

  function downloadBookmarks() {
    var html = generateBookmarkFile();
    if (!html) {
      alert("未找到可导出的书签");
      return;
    }
    var blob = new Blob(["\ufeff" + html], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "axutongxue-bookmarks.html";
    a.target = "_self";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  /* ---------------- 密码弹窗 ---------------- */
  function buildModalHtml() {
    return (
      '<div id="axuBmMask" style="position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px">' +
      '<div style="background:#fff;border-radius:10px;max-width:340px;width:100%;padding:22px 20px;box-shadow:0 8px 30px rgba(0,0,0,.25);font-size:14px;color:#333;box-sizing:border-box">' +
      '<div style="font-size:17px;font-weight:700;margin-bottom:10px">获取全站书签</div>' +
      '<div style="line-height:1.9;color:#555;margin-bottom:14px">① 关注微信公众号「<b>TURU指南</b>」<br>② 私信发送「<b>获取密码</b>」<br>③ 输入收到的密码即可下载</div>' +
      '<input id="axuBmPwd" type="password" placeholder="请输入获取密码" autocomplete="off" style="width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #ccc;border-radius:6px;font-size:14px;outline:none" />' +
      '<div id="axuBmErr" style="color:#e53935;font-size:12px;min-height:18px;margin-top:6px"></div>' +
      '<div style="display:flex;gap:10px;margin-top:4px">' +
      '<button id="axuBmCancel" style="flex:1;padding:9px 0;border:1px solid #ccc;background:#fff;border-radius:6px;cursor:pointer;font-size:14px">取消</button>' +
      '<button id="axuBmOk" style="flex:1;padding:9px 0;border:none;background:#07c160;color:#fff;border-radius:6px;cursor:pointer;font-size:14px">获取全站书签</button>' +
      "</div>" +
      '<div id="axuBmBusy" style="display:none;text-align:center;color:#888;font-size:12px;margin-top:10px">正在校验密码，请稍候…</div>' +
      "</div></div>"
    );
  }

  function showGate() {
    if (document.getElementById("axuBmMask")) return;
    var div = document.createElement("div");
    div.innerHTML = buildModalHtml();
    document.body.appendChild(div);

    var mask = document.getElementById("axuBmMask");
    var input = document.getElementById("axuBmPwd");
    var err = document.getElementById("axuBmErr");
    var okBtn = document.getElementById("axuBmOk");
    var cancelBtn = document.getElementById("axuBmCancel");
    var busy = document.getElementById("axuBmBusy");

    function closeModal() {
      if (mask && mask.parentNode) {
        mask.parentNode.removeChild(mask);
      }
    }

    function verify() {
      var pwd = input.value || "";
      if (!pwd) {
        err.textContent = "请输入密码";
        input.focus();
        return;
      }
      if (!window.crypto || !window.crypto.subtle) {
        err.textContent = "当前浏览器不支持安全校验，请更换浏览器后再试";
        return;
      }
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      busy.style.display = "block";
      err.textContent = "";
      deriveKeyHex(pwd)
        .then(function (hex) {
          var target = deOb(KEY_OB);
          if (hex === target) {
            closeModal();
            downloadBookmarks();
          } else {
            err.textContent = "密码错误，请核对后重试";
            input.value = "";
            input.focus();
          }
        })
        .catch(function (e) {
          err.textContent = "校验失败：" + (e && e.name ? e.name : "?") + " " + (e && e.message ? e.message : "");
        })
        .then(function () {
          okBtn.disabled = false;
          cancelBtn.disabled = false;
          busy.style.display = "none";
        });
    }

    okBtn.addEventListener("click", verify);
    cancelBtn.addEventListener("click", closeModal);
    mask.addEventListener("click", function (e) {
      if (e.target === mask) closeModal();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") verify();
    });
    setTimeout(function () {
      input.focus();
    }, 50);
  }

  function exportBookmarks() {
    showGate();
  }

  window.exportBookmarks = exportBookmarks;
})();
