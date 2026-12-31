"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var cheerio = require("cheerio");
var fetchLib = require("@libs/fetch");
var novelStatusLib = require("@libs/novelStatus");
var filterInputsLib = require("@libs/filterInputs");

var load = cheerio.load;
var fetchApi = fetchLib.fetchApi;
var NovelStatus = novelStatusLib.NovelStatus;
var FilterTypes = filterInputsLib.FilterTypes;

var CFG = {
  "id": "twkan",
  "name": "台灣小說網 (TWKan)",
  "site": "https://twkan.com",
  "version": "1.2.0",
  "iconUrl": "https://twkan.com/images/m_ios72.png",
  "lang": "中文, 汉语, 漢語",
  "template": "shuba69_twkan",
  "charset": "auto",
  "cloudflareMode": "auto_then_webview",
  "userAgent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  "popularUrlPattern": "{site}/novels/class/0_{page}.html",
  "latestUrlPattern": "{site}/last",
  "categoryUrlPattern": "{site}/novels/class/{category}_{page}.html",
  "rankUrlPattern": "{site}/novels/{sort}",
  "fullUrlPattern": "{site}/novels/full",
  "searchUrl": "{site}/search",
  "searchMethod": "POST",
  "searchQueryParam": "searchkey",
  "searchExtraParams": "searchtype=all",
  "novelPathPattern": "/book/{id}.html",
  "chapterAjaxPattern": "/ajax_novels/chapterlist/{id}.html",
  "chapterCatalogFallbackPattern": "/book/{id}/index.html",
  "listItemSelector": ".newbox ul li, .newnovels ul li, #article_list_content li, ul.book_list li, .book-item, .book-coverlist, table tr",
  "listTitleSelector": "h3 a, .newnav h3 a, h3, .bookname a, h4.name a, h4.name, h4 a",
  "listLinkSelector": "h3 a, .newnav h3 a, .bookname a, a.imgbox, a.cover, a[href*=\"/book/\"]",
  "listCoverSelector": "img",
  "novelTitleSelector": ".booknav2 h1 a, .booknav2 h1, .bookinfo h1, h1",
  "novelAuthorSelector": ".booknav2 p a[href*=\"/author/\"], .booknav2 p:contains(\"作者\"), .author a, meta[property=\"og:novel:author\"]",
  "novelCoverSelector": "meta[property=\"og:image\"], .bookimg2 img, .bookimg img, div.cover img",
  "novelSummarySelector": "meta[property=\"og:description\"], .navtxt p, .navtxt, #intro, #bookIntro",
  "novelStatusSelector": "meta[property=\"og:novel:status\"], .booknav2 p, .bookinfo",
  "novelGenresSelector": "meta[property=\"og:novel:category\"], .booknav2 p a[href*=\"/class/\"], .booknav2 p a[href*=\"sort\"]",
  "ongoingKeywords": [
    "連載",
    "连载",
    "進行",
    "Ongoing"
  ],
  "completedKeywords": [
    "完本",
    "全本",
    "已完",
    "完結",
    "完结",
    "Completed"
  ],
  "chapterLinkSelector": "ul li a[href*=\"/txt/\"], ul li a, #catalog ul li a, .catalog ul li a, .mu_contain ul li a, dl dd a",
  "chapterNextPageSelector": "a:contains(\"下一頁\"), a:contains(\"下一页\"), .listpage a.onclick",
  "reverseChapters": "auto",
  "chapterContentSelector": "#txtcontent0, #txtcontent, .txtnav, .txt_center, #content, #chaptercontent",
  "chapterRemoveSelectors": [
    "script",
    "style",
    "ins",
    ".adsbygoogle",
    ".txtinfo",
    ".txtcenter",
    ".bottom-ad",
    ".contentadv",
    ".hide720",
    ".page1",
    ".ad",
    ".ads",
    ".social-share",
    ".share-buttons",
    "#ad",
    "h1"
  ],
  "chapterFilterWords": [
    "台灣小說網",
    "twkan.com",
    "twkan",
    "記住網址",
    "最新網址",
    "本章未完",
    "請記住本站",
    "報錯章節",
    "請瀏覽器訪問"
  ],
  "webStorageUtilized": false,
  "sendRefererOnImages": true
};

var CHALLENGE_PATTERNS = [
  /just a moment/i,
  /attention required!\s*\|\s*cloudflare/i,
  /checking your browser/i,
  /enable javascript and cookies/i,
  /cf-challenge/i,
  /cf-browser-verification/i,
  /challenges\.cloudflare\.com/i,
  /window\._cf_chl_opt/i,
  /403 access denied/i,
  /one moment, please/i,
  /un instant/i,
  /ddos-guard/i,
  /bot verification/i
];

function isChallengeHtml(html, status) {
  if (status === 403 || status === 503) {
    if (!html || html.length < 40000) return true;
  }
  if (!html) return false;
  var titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  var title = titleMatch ? titleMatch[1].trim() : "";
  if (title && /just a moment|attention required|cloudflare|access denied|bot verification|one moment/i.test(title)) {
    return true;
  }
  var sample = html.slice(0, 12000);
  var hits = 0;
  for (var i = 0; i < CHALLENGE_PATTERNS.length; i++) {
    if (CHALLENGE_PATTERNS[i].test(sample)) {
      hits++;
      if (hits >= 1 && (title.length < 40 || /cloudflare|moment|denied|checking|verification/i.test(title))) {
        return true;
      }
    }
  }
  return false;
}

function makeCloudflareError(url, status, reason) {
  var err = new Error(
    "Cloudflare / حماية الموقع تمنع السحب التلقائي (" +
      (status || "challenge") +
      "). يرجى فتح الموقع عبر WebView في تطبيق LNReader وإتمام التحقق ثم العودة. [" +
      (reason || url) +
      "]"
  );
  err.name = "PluginError";
  err.code = "Cloudflare is blocking requests. Try again later.";
  err.status = status || 403;
  err.url = url;
  return err;
}

function makeHttpError(url, status) {
  if (status === 403 || status === 503) {
    return makeCloudflareError(url, status, "HTTP " + status);
  }
  var msg = status === 429
    ? "Too many requests (429). Please try again later."
    : status === 404
    ? "Novel or page not found (404): " + url
    : "HTTP error " + status + " while fetching " + url;
  var err = new Error(msg);
  err.name = "PluginError";
  err.status = status;
  err.url = url;
  return err;
}

function detectCharsetFromBuffer(bytes, contentTypeHeader) {
  if (CFG.charset && CFG.charset !== "auto") {
    return CFG.charset;
  }
  var ct = String(contentTypeHeader || "").toLowerCase();
  if (ct.includes("gbk") || ct.includes("gb2312") || ct.includes("gb18030")) return "gbk";
  if (ct.includes("big5")) return "big5";
  if (ct.includes("utf-8") || ct.includes("utf8")) return "utf-8";
  var asciiHead = "";
  var len = Math.min(bytes.length, 2048);
  for (var i = 0; i < len; i++) {
    asciiHead += String.fromCharCode(bytes[i]);
  }
  var metaMatch = asciiHead.match(/charset=["']?\s*([a-zA-Z0-9_-]+)/i);
  if (metaMatch) {
    var m = metaMatch[1].toLowerCase();
    if (m.includes("gbk") || m.includes("gb2312") || m.includes("gb18030")) return "gbk";
    if (m.includes("big5")) return "big5";
    return "utf-8";
  }
  return "utf-8";
}

function decodeHtmlBytes(arrayBuffer, contentTypeHeader) {
  var bytes = new Uint8Array(arrayBuffer);
  var charset = detectCharsetFromBuffer(bytes, contentTypeHeader);
  try {
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder(charset).decode(bytes);
    }
  } catch (e) {
    try {
      return new TextDecoder("utf-8").decode(bytes);
    } catch (e2) {}
  }
  var out = "";
  for (var i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function normalizePath(rawHref, baseSite) {
  if (!rawHref) return "";
  var h = String(rawHref).trim();
  if (!h || h === "#" || /^javascript:/i.test(h) || /^mailto:/i.test(h)) return "";
  if (h.startsWith("//")) {
    h = "https:" + h;
  }
  if (/^https?:\/\//i.test(h)) {
    try {
      var u = new URL(h);
      var b = new URL(baseSite);
      if (u.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "")) {
        return u.pathname + u.search;
      }
      return h;
    } catch (e) {
      return h.replace(baseSite, "");
    }
  }
  return h.startsWith("/") ? h : "/" + h;
}

function absoluteUrl(rawUrl, baseSite) {
  if (!rawUrl) return "";
  var u = String(rawUrl).trim();
  if (!u || /^data:/i.test(u)) return "";
  if (u.startsWith("//")) return "https:" + u;
  if (/^https?:\/\//i.test(u)) return u;
  try {
    return new URL(u, baseSite + "/").toString();
  } catch (e) {
    return baseSite + (u.startsWith("/") ? u : "/" + u);
  }
}

function extractBookId(input) {
  if (!input) return "";
  var s = String(input).trim();
  if (/^#?\d{2,}$/.test(s)) return s.replace(/^#/, "");
  var m =
    s.match(/\/book\/(\d+)/i) ||
    s.match(/\/info\/(\d+)/i) ||
    s.match(/\/novel\/(\d+)/i) ||
    s.match(/\/indexlist\/(\d+)/i) ||
    s.match(/\/chapterlist\/(\d+)/i) ||
    s.match(/(\d{2,})\.html(?:[?#]|$)/i);
  return m ? m[1] : "";
}

function extractChapterNumber(title) {
  if (!title) return null;
  var m = String(title).match(/第\s*(\d+)\s*[章回話话節节卷]|(?:chapter|ch\.?|ep\.?|الفصل)\s*(\d+)/i);
  if (m) {
    var num = parseInt(m[1] || m[2], 10);
    if (!isNaN(num)) return num;
  }
  var m2 = String(title).match(/^\s*(\d{1,5})[\s.、:：-]/);
  if (m2) {
    var n2 = parseInt(m2[1], 10);
    if (!isNaN(n2)) return n2;
  }
  return null;
}

function isSameUrl(a, b) {
  return String(a || "").replace(/\/+$/, "") === String(b || "").replace(/\/+$/, "");
}

function parseFormExtra(extraStr) {
  var pairs = {};
  if (!extraStr) return pairs;
  var parts = extraStr.split("&");
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i].trim();
    if (!p) continue;
    var eq = p.indexOf("=");
    if (eq > 0) {
      pairs[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
    }
  }
  return pairs;
}

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

// Pure-JS Base64 decoder (works safely in React Native / Hermes without global atob)
var STD_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeCustomBase64(str, alphabet) {
  var alpha = alphabet || STD_B64;
  var clean = String(str || "").replace(/\s+/g, "");
  var map = {};
  for (var m = 0; m < alpha.length; m++) {
    map[alpha.charAt(m)] = m;
  }
  var bytes = [];
  var i = 0;
  while (i < clean.length) {
    var c1 = clean.charAt(i++);
    var c2 = clean.charAt(i++);
    var c3 = clean.charAt(i++);
    var c4 = clean.charAt(i++);
    var a = map[c1];
    var b = map[c2];
    if (a === undefined || b === undefined) break;
    var ci = c3 === "=" || !c3 ? -1 : map[c3];
    var di = c4 === "=" || !c4 ? -1 : map[c4];
    var n = (a << 18) | (b << 12) | ((ci < 0 || ci === undefined ? 0 : ci) << 6) | (di < 0 || di === undefined ? 0 : di);
    bytes.push((n >>> 16) & 255);
    if (ci >= 0 && ci !== undefined) bytes.push((n >>> 8) & 255);
    if (di >= 0 && di !== undefined) bytes.push(n & 255);
  }
  return new Uint8Array(bytes);
}

function bytesToLatin1(bytes) {
  var s = "";
  for (var i = 0; i < bytes.length; i++) {
    s += String.fromCharCode(bytes[i]);
  }
  return s;
}

function decodeUtf8Bytes(bytes) {
  try {
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8").decode(bytes);
    }
  } catch (e) {}
  try {
    return decodeURIComponent(escape(bytesToLatin1(bytes)));
  } catch (e2) {
    return bytesToLatin1(bytes);
  }
}

function extractShubaKeyArray(code) {
  var match = code.match(/=\s*\[((?:\(\d+\s*[\^+-]\s*\d+\)\s*,?\s*)+)\]/);
  if (!match) return null;
  var key = [];
  var re = /\((\d+)\s*([\^+-])\s*(\d+)\)/g;
  var expr;
  while ((expr = re.exec(match[1])) !== null) {
    var a = parseInt(expr[1], 10);
    var op = expr[2];
    var b = parseInt(expr[3], 10);
    if (op === "^") key.push(a ^ b);
    else if (op === "+") key.push(a + b);
    else key.push(a - b);
  }
  return key.length > 0 ? key : null;
}

function runShubaCipher(code, ciphertext) {
  // Cipher 5: Custom-alphabet base64 + reverse bytes + XOR key + ((i*mul+add)&255)
  var alphaMatch = code.match(/"([A-Za-z0-9+/]{10,})"\s*\+\s*"([A-Za-z0-9+/]{10,})"/);
  if (alphaMatch) {
    var alphabet = alphaMatch[1] + alphaMatch[2];
    var key5 = extractShubaKeyArray(code);
    var linMatch = code.match(/\*\s*(\d+)\s*\+\s*(\d+)\)\s*&\s*255/);
    if (!key5 || !linMatch) return null;
    var mul5 = parseInt(linMatch[1], 10);
    var add5 = parseInt(linMatch[2], 10);
    var raw5 = decodeCustomBase64(ciphertext, alphabet);
    var out5 = new Uint8Array(raw5.length);
    for (var i5 = 0; i5 < raw5.length; i5++) {
      var b5 = raw5[raw5.length - 1 - i5];
      out5[i5] = b5 ^ key5[i5 % key5.length] ^ ((i5 * mul5 + add5) & 255);
    }
    return out5;
  }

  // Cipher 4: Base64 + LCG stream cipher + subtract offset
  if (code.includes("Math.imul")) {
    var seedMatch = code.match(/=\s*(\d+)\s*>>>\s*0/);
    var mulMatch = code.match(/Math\.imul\([^,]+,\s*(\d+)\)/);
    var incMatch = code.match(/\+\s*(\d+)\)\s*>>>\s*0/);
    var subMatch = code.match(/-\s*(\d+)\s*\+\s*256\)\s*&\s*255/);
    if (!seedMatch || !mulMatch || !incMatch || !subMatch) return null;
    var state = parseInt(seedMatch[1], 10) >>> 0;
    var a4 = parseInt(mulMatch[1], 10);
    var c4 = parseInt(incMatch[1], 10);
    var sub4 = parseInt(subMatch[1], 10);
    var raw4 = decodeCustomBase64(ciphertext, STD_B64);
    var out4 = new Uint8Array(raw4.length);
    for (var i4 = 0; i4 < raw4.length; i4++) {
      state = (Math.imul(state, a4) + c4) >>> 0;
      out4[i4] = ((raw4[i4] ^ ((state >>> 16) & 255)) - sub4 + 256) & 255;
    }
    return out4;
  }

  // Cipher 3: Base64 + RC4
  if (code.includes("<256;") || code.includes("< 256;")) {
    var key3 = extractShubaKeyArray(code);
    if (!key3) return null;
    var raw3 = decodeCustomBase64(ciphertext, STD_B64);
    var s = new Uint8Array(256);
    for (var k = 0; k < 256; k++) s[k] = k;
    var j = 0;
    for (var k2 = 0; k2 < 256; k2++) {
      j = (j + s[k2] + key3[k2 % key3.length]) & 255;
      var tmp = s[k2];
      s[k2] = s[j];
      s[j] = tmp;
    }
    var out3 = new Uint8Array(raw3.length);
    var x = 0;
    j = 0;
    for (var i3 = 0; i3 < raw3.length; i3++) {
      x = (x + 1) & 255;
      j = (j + s[x]) & 255;
      var t3 = s[x];
      s[x] = s[j];
      s[j] = t3;
      out3[i3] = raw3[i3] ^ s[(s[x] + s[j]) & 255];
    }
    return out3;
  }

  // Cipher 1: Reverse-Base64 + Right-Rotate + Rotating-Key XOR
  var rotMatch = code.match(/>>>\s*(\d+)\)\s*\|\s*\([^)]+<<\s*(\d+)/);
  if (rotMatch && code.indexOf(".reverse().join('')") !== -1) {
    var key1 = extractShubaKeyArray(code);
    if (!key1) return null;
    var r = parseInt(rotMatch[1], 10);
    var l = parseInt(rotMatch[2], 10);
    var raw1 = decodeCustomBase64(ciphertext.split("").reverse().join(""), STD_B64);
    var out1 = new Uint8Array(raw1.length);
    for (var i1 = 0; i1 < raw1.length; i1++) {
      var b1 = raw1[i1];
      b1 = ((b1 >>> r) | (b1 << l)) & 255;
      out1[i1] = b1 ^ key1[i1 % key1.length];
    }
    return out1;
  }

  // Cipher 2: Base64 + CBC-Feedback XOR
  var ivMatch = code.match(/atob\([^)]+\)\s*,\s*_[a-zA-Z0-9_]+\s*=\s*(\d+)\s*,/);
  var cbcMulMatch = code.match(/\*\s*(\d+)\s*\+\s*_[a-zA-Z0-9_]+\)\s*&\s*255/);
  if (ivMatch && cbcMulMatch) {
    var key2 = extractShubaKeyArray(code);
    if (!key2) return null;
    var prev = parseInt(ivMatch[1], 10);
    var mul2 = parseInt(cbcMulMatch[1], 10);
    var raw2 = decodeCustomBase64(ciphertext, STD_B64);
    var out2 = new Uint8Array(raw2.length);
    for (var i2 = 0; i2 < raw2.length; i2++) {
      var c2 = raw2[i2];
      out2[i2] = c2 ^ key2[i2 % key2.length] ^ ((i2 * mul2 + prev) & 255);
      prev = c2;
    }
    return out2;
  }

  return null;
}

function decryptShubaPagePayload($) {
  var foundBytes = null;
  $("script").each(function (_, el) {
    if (foundBytes) return;
    var code = $(el).html() || $(el).text() || "";
    if (!code || code.indexOf(".join('')") === -1 || code.indexOf("getAttribute(") === -1) return;
    var elMatch = code.match(/document\.getElementById\(["']([^"']+)["']\)/);
    var attrMatch = code.match(/\.getAttribute\(["'](data-[^"']+)["']\)/);
    var chunksMatch = code.match(/\+\s*(\[[^\]]+\])\.join\(''\)/);
    if (!elMatch || !attrMatch || !chunksMatch) return;
    var targetEl = $("#" + elMatch[1]);
    if (!targetEl.length) return;
    var part1 = targetEl.attr(attrMatch[1]) || "";
    var chunks;
    try {
      chunks = JSON.parse(chunksMatch[1]);
    } catch (e) {
      return;
    }
    var ciphertext = part1 + chunks.join("");
    var decrypted = runShubaCipher(code, ciphertext);
    if (decrypted) {
      foundBytes = decrypted;
    }
  });
  return foundBytes;
}

function extractShubaTocPage($, baseSite, currentUrl) {
  var bytes = decryptShubaPagePayload($);
  if (bytes) {
    var text = bytesToLatin1(bytes);
    var lines = text.split("\n");
    var mode = lines[0];
    var prefix = lines[1] || "";
    var suffix = lines[2] || "";
    var ids = [];
    if (mode === "1") {
      var parts = (lines[3] || "").split(",");
      var n = 0;
      for (var i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        n = i === 0 ? parseInt(parts[i], 36) : n + parseInt(parts[i], 36);
        ids.push(String(n));
      }
    } else {
      ids = (lines[3] || "").split("\t").filter(Boolean);
    }
    var items = $("ul.last9 li:not(.title) .ch-item");
    var decChapters = [];
    var count = Math.min(items.length, ids.length);
    for (var j = 0; j < count; j++) {
      var relUrl = prefix + ids[j] + suffix;
      var title = $(items[j]).text().replace(/\(\d+\s*\/\s*\d+\)\s*$/, "").trim();
      var path = normalizePath(relUrl, baseSite);
      if (path && title) {
        decChapters.push({ name: title, path: path });
      }
    }
    var pagePrefix = lines[5] || "";
    var pageSuffix = lines[6] || "";
    return {
      chapters: decChapters,
      pageUrlFor: function (page) {
        if (pagePrefix) return absoluteUrl(pagePrefix + String(page) + pageSuffix, baseSite);
        var opt = $("#indexselect-top option").eq(page - 1);
        var val = opt.attr("value");
        if (val) return absoluteUrl(val, baseSite);
        var m = String(currentUrl || "").match(/(\/indexlist\/\d+)/i);
        return m ? absoluteUrl(m[1] + "/" + page + "/", baseSite) : "";
      }
    };
  }

  // Fallback for non-encrypted TOC pages
  var fallbackChapters = [];
  $(".last9 li:not(.title) a, .last9 li:not(.title) span.protected-chapter-link").each(function (_, el) {
    var $el = $(el);
    var href = $el.attr("href") || $el.attr("data-cid-url") || "";
    var name = $el.text().replace(/\(\d+\s*\/\s*\d+\)\s*$/, "").trim();
    var path = normalizePath(href, baseSite);
    if (path && name && !/^javascript:/i.test(path)) {
      fallbackChapters.push({ name: name, path: path });
    }
  });
  return {
    chapters: fallbackChapters,
    pageUrlFor: function (page) {
      var opt = $("#indexselect-top option").eq(page - 1);
      var val = opt.attr("value");
      if (val) return absoluteUrl(val, baseSite);
      var m = String(currentUrl || "").match(/(\/indexlist\/\d+)/i);
      return m ? absoluteUrl(m[1] + "/" + page + "/", baseSite) : "";
    }
  };
}

function isPlaceholderCover(rawUrl) {
  var u = String(rawUrl || "").trim().toLowerCase();
  if (!u || u === "about:blank") return true;
  if (u.indexOf("data:image/") === 0) return true;
  if (/\/(nopic|nocover|noimg|no-img|loading|blank|spacer|grey|gray|placeholder|default_cover|default)\b/i.test(u)) return true;
  if (/(nopic|nocover|loading|spacer|grey|blank)\.(gif|png|jpg|jpeg|webp)(\?|$)/i.test(u)) return true;
  return false;
}

function buildJieqiCoverUrl(bookId, baseSite) {
  var num = parseInt(String(bookId || ""), 10);
  if (!bookId || isNaN(num) || num <= 0) return undefined;
  var folder = Math.floor(num / 1000);
  return String(baseSite || "").replace(/\/+$/, "") + "/files/article/image/" + folder + "/" + num + "/" + num + "s.jpg";
}

function extractBgImageUrl($node) {
  if (!$node || !$node.length) return "";
  var style = $node.attr("style") || "";
  if (!style) return "";
  var m = style.match(/background(?:-image)?\s*:\s*url\(\s*["']?([^"')]+)["']?\s*\)/i);
  return m && m[1] ? m[1].trim() : "";
}

function extractImgCoverAttr($img) {
  if (!$img || !$img.length) return "";
  var attrs = ["data-src", "data-original", "data-lazy-src", "data-lazy", "data-echo", "data-bg", "data-url", "data-cover", "src"];
  for (var i = 0; i < attrs.length; i++) {
    var val = $img.attr(attrs[i]);
    if (val && !isPlaceholderCover(val)) return val.trim();
  }
  var srcset = $img.attr("data-srcset") || $img.attr("srcset") || "";
  if (srcset) {
    var first = srcset.split(",")[0].trim().split(/\s+/)[0];
    if (first && !isPlaceholderCover(first)) return first;
  }
  return "";
}

function extractNextPageUrl($, currentUrl, nextPageNo, baseSite) {
  var nextStr = String(nextPageNo);
  var found = "";
  var curClean = String(currentUrl || "").replace(/#.*$/, "");

  var candidates = $("a[rel='next'], a.next, .pagelink a, .page a, .pages a, .pagination a, #pagelink a, .pagebar a, .listpage a, a:contains('下一頁'), a:contains('下一页'), a:contains('Next')");
  candidates.each(function (_, el) {
    if (found) return;
    var $a = $(el);
    var href = ($a.attr("href") || "").trim();
    if (!href || href === "#" || /^javascript:/i.test(href)) return;
    var text = $a.text().replace(/\s+/g, " ").trim();
    var abs = absoluteUrl(href, baseSite);
    if (!abs || isSameUrl(abs, curClean)) return;
    if (
      $a.attr("rel") === "next" ||
      $a.hasClass("next") ||
      /^(下一頁|下一页|下页|next|›|»|>|⟩)$/i.test(text) ||
      /下一頁|下一页/.test(text) ||
      text === nextStr
    ) {
      found = abs;
    }
  });

  if (!found) {
    $("a").each(function (_, el) {
      if (found) return;
      var $a = $(el);
      var text = $a.text().replace(/\s+/g, " ").trim();
      if (!/^(下一頁|下一页)$/.test(text)) return;
      var href = ($a.attr("href") || "").trim();
      if (!href || href === "#" || /^javascript:/i.test(href)) return;
      var abs = absoluteUrl(href, baseSite);
      if (abs && !isSameUrl(abs, curClean)) found = abs;
    });
  }

  return found;
}

function hasPaginationContainer($) {
  return $(".pagelink, #pagelink, .pagebar, .pagination, .pages, .listpage, .page_num, .page").find("a").length >= 1;
}

function TwkanPlugin() {
  this.id = CFG.id;
  this.name = CFG.name;
  this.icon = "src/cn/" + CFG.id + "/icon.png";
  this.site = CFG.site;
  this.version = CFG.version;
  this.webStorageUtilized = CFG.webStorageUtilized;
  this.imageRequestInit = CFG.sendRefererOnImages
    ? {
        headers: {
          "Referer": CFG.site + "/",
          "User-Agent": CFG.userAgent
        }
      }
    : undefined;
  this.filters = {
  "sort": {
    "label": "القائمة / الترتيب (排行)",
    "value": "class",
    "options": [
      {
        "label": "تصفح كل الروايات (صفحات متعددة)",
        "value": "class"
      },
      {
        "label": "آخر التحديثات (صفحات متعددة · /last)",
        "value": "last"
      },
      {
        "label": "الأكثر شهرة (熱門)",
        "value": "hot"
      },
      {
        "label": "المكتملة (完本)",
        "value": "full"
      },
      {
        "label": "الكتب الجديدة (最新上架)",
        "value": "newhot"
      }
    ],
    "type": FilterTypes.Picker
  },
  "category": {
    "label": "التصنيف (分類)",
    "value": "0",
    "options": [
      {
        "label": "الكل (全部分類)",
        "value": "0"
      },
      {
        "label": "خيال وفانتازيا (玄幻奇幻)",
        "value": "1"
      },
      {
        "label": "ووشيا وشيانشيا (武俠仙俠)",
        "value": "2"
      },
      {
        "label": "حضري معاصر (現代都市)",
        "value": "3"
      },
      {
        "label": "تاريخي وعسكري (歷史軍事)",
        "value": "4"
      },
      {
        "label": "خيال علمي وغموض (科幻靈異)",
        "value": "5"
      },
      {
        "label": "ألعاب ورياضة إلكترونية (遊戲競技)",
        "value": "6"
      },
      {
        "label": "روايات نسائية (女生頻道)",
        "value": "7"
      },
      {
        "label": "أخرى (其他類型)",
        "value": "8"
      }
    ],
    "type": FilterTypes.Picker
  }
};
  this._nextPageUrls = {};
  this._endedFilters = {};
  this._browseSeenPaths = {};
}

TwkanPlugin.prototype.buildHeaders = function (extra, referer) {
  var headers = {
    "User-Agent": CFG.userAgent,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
    "Upgrade-Insecure-Requests": "1",
    "Referer": referer || CFG.site + "/"
  };
  if (extra) {
    var keys = Object.keys(extra);
    for (var i = 0; i < keys.length; i++) {
      headers[keys[i]] = extra[keys[i]];
    }
  }
  return headers;
};

TwkanPlugin.prototype.requestHtml = async function (url, options) {
  var opts = options || {};
  var method = opts.method || "GET";
  var referer = opts.referer || CFG.site + "/";
  var reqHeaders = this.buildHeaders(opts.headers, referer);
  var fetchInit = {
    method: method,
    headers: reqHeaders,
    credentials: "include"
  };
  if (opts.body !== undefined) {
    fetchInit.body = opts.body;
  }

  var maxAttempts = opts.allowSoftRetry === false ? 1 : 2;
  var canUseWebview = method === "GET" && typeof fetchLib.fetchViaWebview === "function";
  var lastErr = null;

  // For webview_first mode on GET requests, try LNReader's hidden WebView first
  if (CFG.cloudflareMode === "webview_first" && canUseWebview) {
    try {
      var wvFirst = await fetchLib.fetchViaWebview(url, { timeoutMs: 35000, settleMs: 600 });
      if (wvFirst && (wvFirst.ok || wvFirst.html) && wvFirst.html && !isChallengeHtml(wvFirst.html, 200)) {
        return { html: wvFirst.html, finalUrl: url, status: 200 };
      }
    } catch (wvErr) {}
  }

  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      var res = await fetchApi(url, fetchInit);
      var buffer = await res.arrayBuffer();
      var ct = res.headers && typeof res.headers.get === "function" ? res.headers.get("content-type") : "";
      var html = decodeHtmlBytes(buffer, ct);
      var finalUrl = res.url || url;

      if (isChallengeHtml(html, res.status)) {
        if (canUseWebview) {
          try {
            var wv = await fetchLib.fetchViaWebview(url, { timeoutMs: 35000, settleMs: 600 });
            if (wv && (wv.ok || wv.html) && wv.html && !isChallengeHtml(wv.html, 200)) {
              return { html: wv.html, finalUrl: url, status: 200 };
            }
          } catch (wvErr2) {}
        }
        throw makeCloudflareError(url, res.status, "Challenge detected");
      }

      if (!res.ok) {
        if ((res.status === 429 || res.status === 502 || res.status === 504) && attempt < maxAttempts) {
          await sleep(1200 * attempt);
          continue;
        }
        if (opts.allowNotFound && res.status === 404) {
          return { html: "", finalUrl: finalUrl, status: 404 };
        }
        throw makeHttpError(url, res.status);
      }

      return { html: html, finalUrl: finalUrl, status: res.status };
    } catch (err) {
      lastErr = err;
      if (err && (err.name === "PluginError" || err.status === 403 || err.status === 503 || err.status === 404)) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await sleep(800);
        continue;
      }
    }
  }
  throw lastErr || makeHttpError(url, 0);
};

TwkanPlugin.prototype.parseNovelListFromHtml = function (html) {
  var self = this;
  var $ = load(html);
  var results = [];
  var seenMap = {};
  var isBookFamily = CFG.template === "shuba69_twkan" || CFG.template === "shuba69tw";

  function extractCardCover($el, $link, bookId) {
    var imgs = $el.find(CFG.listCoverSelector);
    for (var i = 0; i < imgs.length; i++) {
      var found = extractImgCoverAttr($(imgs[i]));
      if (found) return found;
    }
    var bg = extractBgImageUrl($el) || extractBgImageUrl($link);
    if (bg && !isPlaceholderCover(bg)) return bg;
    var styled = $el.find("[style*='background']");
    for (var j = 0; j < styled.length; j++) {
      var bg2 = extractBgImageUrl($(styled[j]));
      if (bg2 && !isPlaceholderCover(bg2)) return bg2;
    }
    if (isBookFamily && bookId) {
      return buildJieqiCoverUrl(bookId, self.site) || "";
    }
    return "";
  }

  function addItem(name, rawHref, rawCover, isFallbackCoverOnly) {
    var cleanName = String(name || "").replace(/\s+/g, " ").trim();
    var path = normalizePath(rawHref, self.site);
    if (!path) return;
    if (isBookFamily) {
      if (!/\/book\/\d+(?:\.html|\/)?$/i.test(path)) return;
    } else {
      if (/\/(class|rank|full|hot|newhot|search|login|register|history|user|userprofile|reviews|booklist|author|top)\b/i.test(path) && !/\/book\/\d+|\/novel\/[^/]+|\/series\/[^/]+/i.test(path)) {
        return;
      }
    }
    var cleanCover = rawCover && !isPlaceholderCover(rawCover) ? absoluteUrl(rawCover, self.site) : undefined;
    var existing = seenMap[path];
    if (existing) {
      if (!existing.cover && cleanCover) {
        existing.cover = cleanCover;
      } else if (cleanCover && existing.cover && /\/files\/article\/image\//i.test(existing.cover) && !/\/files\/article\/image\//i.test(cleanCover) && !isFallbackCoverOnly) {
        // Prefer an explicit real DOM cover over a synthesized Jieqi fallback if found
        existing.cover = cleanCover;
      }
      if (!isFallbackCoverOnly && cleanName && cleanName.length >= 2 && existing.name.indexOf(cleanName) === 0 && cleanName.length < existing.name.length) {
        existing.name = cleanName;
      }
      return;
    }
    if (isFallbackCoverOnly && results.length > 0) return;
    if (!cleanName) return;
    var bookId = extractBookId(path);
    var finalCover = cleanCover || (isBookFamily && bookId ? buildJieqiCoverUrl(bookId, self.site) : undefined);
    var item = { name: cleanName, path: path, cover: finalCover };
    seenMap[path] = item;
    results.push(item);
  }

  var items = $(CFG.listItemSelector);
  items.each(function (_, el) {
    var $el = $(el);
    // Skip container rows that hold multiple distinct books (e.g., wrapper tables/lists)
    var bookLinks = $el.find('a[href*="/book/"]');
    if (isBookFamily && bookLinks.length > 4) return;
    var $link = $el.find(CFG.listLinkSelector).first();
    var href = $link.attr("href") || $el.attr("href");
    if (!href) return;
    var path = normalizePath(href, self.site);
    var bookId = extractBookId(path);
    var $titleEl = $el.find(CFG.listTitleSelector).first();
    var title = $titleEl.attr("title") || $titleEl.text() || $link.attr("title") || $link.find("img").attr("alt") || $link.text();
    var cover = extractCardCover($el, $link, "");
    addItem(title, href, cover, false);
    if (!cover && isBookFamily && bookId && seenMap[path] && !seenMap[path].cover) {
      seenMap[path].cover = buildJieqiCoverUrl(bookId, self.site);
    }
  });

  // Backfill missing/placeholder covers from split <a><img/></a> elements OR parse full list if selector missed
  var splitCovers = {};
  $('a[href*="/book/"], a[href*="/novel/"], a[href*="/series/"]').each(function (_, el) {
    var $a = $(el);
    var href = $a.attr("href") || "";
    if (!/\/(book|novel|series)\/[a-zA-Z0-9_-]+(?:\.html|\/)?$/i.test(href.replace(self.site, ""))) return;
    var normPath = normalizePath(href, self.site);
    var img = $a.find("img").first();
    var cover = extractImgCoverAttr(img) || extractBgImageUrl($a);
    if (normPath && cover && !isPlaceholderCover(cover) && !splitCovers[normPath]) {
      splitCovers[normPath] = cover;
    }
  });

  var hadItems = results.length > 0;
  $('a[href*="/book/"], a[href*="/novel/"], a[href*="/series/"]').each(function (_, el) {
    var $a = $(el);
    var href = $a.attr("href") || "";
    if (!/\/(book|novel|series)\/[a-zA-Z0-9_-]+(?:\.html|\/)?$/i.test(href.replace(self.site, ""))) return;
    var normPath = normalizePath(href, self.site);
    var img = $a.find("img").first();
    var cover = extractImgCoverAttr(img) || extractBgImageUrl($a) || splitCovers[normPath] || "";
    var title = $a.attr("title") || img.attr("alt") || $a.find("h3, h4").first().text() || $a.text();
    if (!hadItems) {
      if (title && title.trim().length > 1) {
        addItem(title, href, cover, false);
      }
    } else if (cover) {
      addItem(title, href, cover, true);
    }
  });

  // Ensure every book-family item has a valid cover URL using Jieqi formula
  if (isBookFamily) {
    for (var ri = 0; ri < results.length; ri++) {
      if (!results[ri].cover || isPlaceholderCover(results[ri].cover)) {
        var rId = extractBookId(results[ri].path);
        if (rId) results[ri].cover = buildJieqiCoverUrl(rId, self.site);
      }
    }
  }

  return results;
};

TwkanPlugin.prototype.parseSingleNovelCard = function (html, fallbackPath) {
  var $ = load(html);
  var title =
    $(CFG.novelTitleSelector).first().text().trim() ||
    $('meta[property="og:title"]').attr("content") ||
    $("title").text().split(/[-_|]/)[0].trim();
  if (!title) return null;
  var coverEl = $(CFG.novelCoverSelector).first();
  var coverRaw = coverEl.attr("content") || coverEl.attr("data-src") || coverEl.attr("data-original") || coverEl.attr("src");
  var canonical = $('link[rel="canonical"]').attr("href") || $('meta[property="og:url"]').attr("content") || fallbackPath;
  var path = normalizePath(canonical, this.site) || fallbackPath;
  return {
    name: title.replace(/\s+/g, " ").trim(),
    path: path,
    cover: coverRaw ? absoluteUrl(coverRaw, this.site) : undefined
  };
};

TwkanPlugin.prototype.extractChaptersFromDom = function ($, bookId) {
  var self = this;
  var chapters = [];
  var seen = {};

  function pushChapter(name, rawHref) {
    var cleanName = String(name || "").replace(/\s+/g, " ").trim();
    var path = normalizePath(rawHref, self.site);
    if (!cleanName || !path) return;
    if (/^(javascript:|#|mailto:)/i.test(path)) return;
    if (/\/(book\/\d+\/?(?:index\.html)?|ajax_novels|search|novels\/|rank\/|class\/)$/i.test(path)) return;
    if (/開始閱讀|开始阅读|最新章節|最新章节|加入書架|加入书架|上一頁|下一页|下一頁|返回目錄|返回目录|展開全部|展开全部|完整目錄|完整目录/.test(cleanName)) {
      return;
    }
    if (seen[path]) return;
    seen[path] = true;
    chapters.push({
      name: cleanName,
      path: path
    });
  }

  var nodes = $(CFG.chapterLinkSelector);
  nodes.each(function (_, el) {
    var $el = $(el);
    var href = $el.attr("href") || $el.attr("data-href") || $el.attr("data-url") || "";
    if (!href) {
      var onclick = $el.attr("onclick") || "";
      var ocMatch = onclick.match(/['"](\/?[^'"]+\.(?:html|htm)|\/txt\/[^'"]+|\/read\/[^'"]+)['"]/i);
      if (ocMatch) href = ocMatch[1];
    }
    if (!href && bookId) {
      var cid = $el.attr("data-id") || $el.attr("data-cid") || $el.attr("data-chapter-id");
      if (cid) {
        href = "/txt/" + bookId + "/" + cid;
      }
    }
    var name = $el.attr("title") || $el.text();
    if (href && name) {
      pushChapter(name, href);
    }
  });

  if (chapters.length === 0) {
    $("a").each(function (_, el) {
      var $a = $(el);
      var href = $a.attr("href") || "";
      if (
        (bookId && (href.includes("/txt/" + bookId + "/") || href.includes("/book/" + bookId + "/") || href.includes("/read/" + bookId + "/"))) ||
        /\/txt\/\d+\/\d+|\/chapter[\/-]|\/book\/\d+\/\d+\.html/i.test(href)
      ) {
        pushChapter($a.text(), href);
      }
    });
  }

  return chapters;
};

TwkanPlugin.prototype.fetchPaginatedChapters = async function (startUrl, bookId, initialChapters, referer) {
  var self = this;
  var all = initialChapters.slice();
  var seenPaths = {};
  for (var i = 0; i < all.length; i++) seenPaths[all[i].path] = true;

  var visitedPages = {};
  visitedPages[startUrl] = true;
  var currentUrl = startUrl;
  var maxPages = 40;

  for (var p = 0; p < maxPages; p++) {
    var pageRes;
    try {
      pageRes = await self.requestHtml(currentUrl, {
        referer: referer,
        allowNotFound: true,
        allowSoftRetry: false
      });
    } catch (e) {
      if (p === 0) throw e;
      break;
    }
    if (!pageRes || !pageRes.html) break;

    var $ = load(pageRes.html);
    var found = self.extractChaptersFromDom($, bookId);
    for (var j = 0; j < found.length; j++) {
      if (!seenPaths[found[j].path]) {
        seenPaths[found[j].path] = true;
        all.push(found[j]);
      }
    }

    var nextHref = "";
    if (CFG.chapterNextPageSelector) {
      var $next = $(CFG.chapterNextPageSelector).filter(function (_, el) {
        var txt = $(el).text().trim();
        var href = $(el).attr("href") || "";
        return href && !/^javascript:/i.test(href) && (/下一頁|下一页|next/i.test(txt) || $(el).hasClass("next"));
      }).first();
      nextHref = $next.attr("href") || "";
    }
    if (!nextHref) break;
    var nextUrl = absoluteUrl(nextHref, self.site);
    if (!nextUrl || visitedPages[nextUrl]) break;
    visitedPages[nextUrl] = true;
    currentUrl = nextUrl;
  }

  return all;
};

TwkanPlugin.prototype.finalizeChapters = function (chapters) {
  var out = [];
  var seen = {};
  for (var i = 0; i < chapters.length; i++) {
    var c = chapters[i];
    if (!c || !c.path || seen[c.path]) continue;
    seen[c.path] = true;
    out.push({ name: c.name, path: c.path });
  }

  var shouldReverse = false;
  if (CFG.reverseChapters === "always") {
    shouldReverse = true;
  } else if (CFG.reverseChapters === "auto" && out.length >= 2) {
    var firstNum = extractChapterNumber(out[0].name);
    var lastNum = extractChapterNumber(out[out.length - 1].name);
    if (firstNum !== null && lastNum !== null && firstNum > lastNum) {
      shouldReverse = true;
    }
  }

  if (shouldReverse) {
    out.reverse();
  }

  for (var k = 0; k < out.length; k++) {
    out[k].chapterNumber = k + 1;
  }
  return out;
};

TwkanPlugin.prototype.getFilterKey = function (showLatestNovels, filters) {
  var sortVal = filters && filters.sort ? String(filters.sort.value || "") : "";
  var catVal = filters && filters.category ? String(filters.category.value || "") : "";
  return (showLatestNovels ? "latest" : "pop") + "|" + sortVal + "|" + catVal;
};

TwkanPlugin.prototype.buildPopularUrl = function (pageNo, showLatestNovels, filters) {
  var page = pageNo || 1;
  var sortVal = filters && filters.sort ? String(filters.sort.value || "") : "";
  var catVal = filters && filters.category ? String(filters.category.value || "") : "";
  var filterKey = this.getFilterKey(showLatestNovels, filters);

  // Follow the exact next-page URL discovered from the previous page's HTML pagination links
  if (page > 1) {
    if (this._nextPageUrls[filterKey + ":" + page]) {
      return this._nextPageUrls[filterKey + ":" + page];
    }
    if (this._endedFilters[filterKey]) {
      return null;
    }
  }

  var tpl = "";
  var singlePage = false;

  if (showLatestNovels) {
    tpl = CFG.latestUrlPattern || CFG.popularUrlPattern;
  } else if (catVal && catVal !== "0" && catVal !== "all" && catVal !== "none") {
    tpl = CFG.categoryUrlPattern || CFG.popularUrlPattern;
  } else if (sortVal === "home") {
    tpl = this.site + "/";
    singlePage = true;
  } else if (sortVal === "last" && /twkan/i.test(this.site)) {
    tpl = page === 1 ? this.site + "/last" : this.site + "/novels/newhot_{page}.html";
  } else if (sortVal === "hot" && /twkan/i.test(this.site)) {
    tpl = this.site + "/novels/hot";
    singlePage = true;
  } else if (sortVal === "full" && CFG.fullUrlPattern) {
    tpl = CFG.fullUrlPattern;
  } else if (sortVal === "newhot" && CFG.latestUrlPattern) {
    tpl = /twkan/i.test(this.site) ? this.site + "/novels/newhot_{page}.html" : CFG.latestUrlPattern;
  } else if (sortVal === "class" && CFG.categoryUrlPattern) {
    tpl = CFG.categoryUrlPattern;
    catVal = catVal || "0";
  } else if (sortVal && sortVal !== "hot" && sortVal !== "popular" && CFG.rankUrlPattern) {
    tpl = CFG.rankUrlPattern;
  } else {
    tpl = CFG.popularUrlPattern;
  }

  if (showLatestNovels && /twkan/i.test(this.site) && page > 1 && !tpl.includes("{page}")) {
    tpl = this.site + "/novels/newhot_{page}.html";
  }

  if (!tpl.includes("{page}")) {
    singlePage = true;
  }

  if (singlePage && page > 1) {
    return null;
  }

  return tpl
    .replace(/\{site\}/g, this.site)
    .replace(/\{page\}/g, String(page))
    .replace(/\{category\}/g, encodeURIComponent(catVal || "0"))
    .replace(/\{sort\}/g, encodeURIComponent(sortVal || "hot"));
};

TwkanPlugin.prototype.popularNovels = async function (pageNo, options) {
  var opts = options || {};
  var page = pageNo || 1;
  var filterKey = this.getFilterKey(Boolean(opts.showLatestNovels), opts.filters);

  if (page === 1) {
    this._browseSeenPaths[filterKey] = {};
    this._endedFilters[filterKey] = false;
    var nKeys = Object.keys(this._nextPageUrls);
    for (var nk = 0; nk < nKeys.length; nk++) {
      if (nKeys[nk].indexOf(filterKey + ":") === 0) {
        delete this._nextPageUrls[nKeys[nk]];
      }
    }
  }

  var url = this.buildPopularUrl(page, Boolean(opts.showLatestNovels), opts.filters);

  // Single-page lists or filters that reached their final page return [] cleanly
  if (!url) {
    return [];
  }

  var res = await this.requestHtml(url, {
    referer: this.site + "/",
    allowNotFound: true
  });

  if (res.status === 404 || !res.html) {
    if (page > 1) {
      this._endedFilters[filterKey] = true;
      return [];
    }
    var homeUrl = this.site + "/";
    if (!isSameUrl(url, homeUrl)) {
      var homeRes = await this.requestHtml(homeUrl, { referer: homeUrl });
      var homeList = this.parseNovelListFromHtml(homeRes.html);
      var seenHome = this._browseSeenPaths[filterKey] || {};
      for (var hi = 0; hi < homeList.length; hi++) seenHome[homeList[hi].path] = true;
      this._browseSeenPaths[filterKey] = seenHome;
      this._endedFilters[filterKey] = true;
      return homeList;
    }
    return [];
  }

  // Record real next-page URL from the site's HTML pagination bar
  var $p = load(res.html);
  var nextUrl = extractNextPageUrl($p, res.finalUrl || url, page + 1, this.site);
  if (nextUrl) {
    this._nextPageUrls[filterKey + ":" + (page + 1)] = nextUrl;
  } else if (hasPaginationContainer($p)) {
    this._endedFilters[filterKey] = true;
  }

  var list = this.parseNovelListFromHtml(res.html);
  var seen = this._browseSeenPaths[filterKey] || (this._browseSeenPaths[filterKey] = {});
  var unique = [];
  for (var i = 0; i < list.length; i++) {
    if (seen[list[i].path]) continue;
    seen[list[i].path] = true;
    unique.push(list[i]);
  }

  // Prevent duplicate-page infinite loops that cause blank/glitching FlatList rows in LNReader
  if (page > 1 && unique.length === 0) {
    this._endedFilters[filterKey] = true;
    return [];
  }

  return unique;
};

TwkanPlugin.prototype.searchNovels = async function (searchTerm, pageNo) {
  var query = String(searchTerm || "").trim();
  if (!query) return [];
  var page = pageNo || 1;

  // 1. Direct search by novel URL
  if (/^https?:\/\//i.test(query)) {
    var directPath = normalizePath(query, this.site);
    if (directPath) {
      var directRes = await this.requestHtml(absoluteUrl(directPath, this.site), {
        referer: this.site + "/",
        allowNotFound: true
      });
      if (directRes && directRes.html) {
        var card = this.parseSingleNovelCard(directRes.html, directPath);
        if (card) return [card];
      }
    }
  }

  // 2. Direct search by numeric Novel ID (e.g. "104807" or "#104807")
  if (/^#?\d{2,}$/.test(query)) {
    if (page > 1) return [];
    var id = query.replace(/^#/, "");
    var idPath = (CFG.novelPathPattern || "/book/{id}.html").replace(/\{id\}/g, id);
    var idUrl = absoluteUrl(idPath, this.site);
    try {
      var idRes = await this.requestHtml(idUrl, {
        referer: this.site + "/",
        allowNotFound: true
      });
      if (idRes && idRes.html) {
        var idCard = this.parseSingleNovelCard(idRes.html, idPath);
        if (idCard) return [idCard];
      }
    } catch (e) {
      if (e && (e.status === 403 || e.status === 503)) throw e;
    }
  }

  // 3. Primary configured search request
  var searchEndpoint = CFG.searchUrl
    .replace(/\{site\}/g, this.site)
    .replace(/\{query\}/g, encodeURIComponent(query))
    .replace(/\{page\}/g, String(page));

  var res;
  if (CFG.searchMethod === "POST") {
    if (page > 1) return [];
    var params = parseFormExtra(CFG.searchExtraParams);
    params[CFG.searchQueryParam || "searchkey"] = query;
    var bodyParts = [];
    var pKeys = Object.keys(params);
    for (var i = 0; i < pKeys.length; i++) {
      bodyParts.push(encodeURIComponent(pKeys[i]) + "=" + encodeURIComponent(params[pKeys[i]]));
    }
    res = await this.requestHtml(searchEndpoint, {
      method: "POST",
      body: bodyParts.join("&"),
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Origin": this.site
      },
      referer: this.site + "/"
    });
  } else {
    var getUrl = searchEndpoint;
    if (!CFG.searchUrl.includes("{query}")) {
      var sep = getUrl.includes("?") ? "&" : "?";
      getUrl += sep + encodeURIComponent(CFG.searchQueryParam || "q") + "=" + encodeURIComponent(query);
      if (CFG.searchExtraParams) {
        getUrl += "&" + CFG.searchExtraParams;
      }
    }
    res = await this.requestHtml(getUrl, { referer: this.site + "/" });
  }

  if (!res || !res.html) return [];

  // Check if site redirected directly to a single novel page
  var list = this.parseNovelListFromHtml(res.html);
  if (list.length === 0) {
    var singleCard = this.parseSingleNovelCard(res.html, normalizePath(res.finalUrl, this.site) || "/");
    if (singleCard && singleCard.path && !/\/search/i.test(singleCard.path)) {
      return [singleCard];
    }
  }
  return list;
};

TwkanPlugin.prototype.parseNovel = async function (novelPath) {
  var path = normalizePath(novelPath, this.site) || novelPath;
  if (/^#?\d{2,}$/.test(String(path).trim())) {
    path = (CFG.novelPathPattern || "/book/{id}.html").replace(/\{id\}/g, String(path).trim().replace(/^#/, ""));
  }
  var url = this.resolveUrl(path, true);
  var res = await this.requestHtml(url, { referer: this.site + "/" });
  var $ = load(res.html);
  var bookId = extractBookId(path) || extractBookId(res.finalUrl) || extractBookId($('link[rel="canonical"]').attr("href") || "");

  var name =
    $(CFG.novelTitleSelector).first().text().replace(/\s+/g, " ").trim() ||
    $('meta[property="og:title"]').attr("content") ||
    "Untitled Novel";

  var coverEl = $(CFG.novelCoverSelector).first();
  var coverRaw =
    coverEl.attr("content") ||
    extractImgCoverAttr(coverEl) ||
    extractBgImageUrl(coverEl);
  var cover = coverRaw && !isPlaceholderCover(coverRaw) ? absoluteUrl(coverRaw, this.site) : undefined;
  if (!cover && bookId && (CFG.template === "shuba69_twkan" || CFG.template === "shuba69tw" || /twkan|69shuba/i.test(this.site))) {
    cover = buildJieqiCoverUrl(bookId, this.site);
  }

  var authorEl = $(CFG.novelAuthorSelector).first();
  var author = (authorEl.attr("content") || authorEl.text() || "")
    .replace(/作者\s*[:：]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

  var summaryEl = $(CFG.novelSummarySelector).first();
  var summary = "";
  if (summaryEl.length) {
    var clone = summaryEl.clone();
    clone.find("script, style").remove();
    summary = (clone.attr("content") || clone.text() || "").replace(/\s+/g, " ").trim();
  }

  var statusText = "";
  $(CFG.novelStatusSelector).each(function (_, el) {
    var $s = $(el);
    statusText += " " + ($s.attr("content") || $s.text() || "");
  });
  var status = NovelStatus.Unknown;
  var completedList = CFG.completedKeywords || [];
  var ongoingList = CFG.ongoingKeywords || [];
  for (var cIdx = 0; cIdx < completedList.length; cIdx++) {
    if (completedList[cIdx] && statusText.toLowerCase().includes(completedList[cIdx].toLowerCase())) {
      status = NovelStatus.Completed;
      break;
    }
  }
  if (status === NovelStatus.Unknown) {
    for (var oIdx = 0; oIdx < ongoingList.length; oIdx++) {
      if (ongoingList[oIdx] && statusText.toLowerCase().includes(ongoingList[oIdx].toLowerCase())) {
        status = NovelStatus.Ongoing;
        break;
      }
    }
  }

  var genresArr = [];
  $(CFG.novelGenresSelector).each(function (_, el) {
    var g = ($(el).attr("content") || $(el).text() || "").trim();
    if (g && genresArr.indexOf(g) === -1) genresArr.push(g);
  });

  // Collect chapters from ALL available endpoints and pick the fullest list
  var bestChapters = this.extractChaptersFromDom($, bookId);

  // Special engine for 69shuba.tw encrypted /indexlist/{id}/ TOC + multi-page pagination
  if (CFG.template === "shuba69tw" || /69shuba\.tw/i.test(this.site)) {
    var tocLinkHref = $('table.book-op a[href^="/indexlist/"], ul.last9 li.more a[href^="/indexlist/"], a[href^="/indexlist/"]').first().attr("href");
    var tocStartUrl = tocLinkHref
      ? absoluteUrl(tocLinkHref, this.site)
      : bookId
      ? this.site + "/indexlist/" + bookId + "/"
      : "";
    if (tocStartUrl) {
      var tocRes = await this.requestHtml(tocStartUrl, { referer: url, allowNotFound: true });
      var $toc = tocRes && tocRes.html ? load(tocRes.html) : $;
      var firstToc = extractShubaTocPage($toc, this.site, tocStartUrl);
      var collected = firstToc.chapters.slice();
      var totalTocPages = $toc("#indexselect-top option").length || 1;
      for (var tp = 2; tp <= totalTocPages && tp <= 50; tp++) {
        var nextTocUrl = firstToc.pageUrlFor(tp);
        if (!nextTocUrl) break;
        await sleep(350);
        var nextTocRes = await this.requestHtml(nextTocUrl, {
          referer: tocStartUrl,
          allowNotFound: true,
          allowSoftRetry: false
        });
        if (!nextTocRes || !nextTocRes.html) break;
        var $nextToc = load(nextTocRes.html);
        var part = extractShubaTocPage($nextToc, this.site, nextTocUrl).chapters;
        for (var pi = 0; pi < part.length; pi++) collected.push(part[pi]);
      }
      if (collected.length > bestChapters.length) {
        bestChapters = collected;
      }
    }
  } else {
    // Strategy A: AJAX full chapter list endpoint (e.g., twkan & 69shuba /ajax_novels/chapterlist/{id}.html)
    if (CFG.chapterAjaxPattern && (bookId || CFG.chapterAjaxPattern.includes("{novelPath}"))) {
      var ajaxPath = CFG.chapterAjaxPattern
        .replace(/\{id\}/g, bookId)
        .replace(/\{novelPath\}/g, path.replace(/\/?$/, "/"));
      var ajaxUrl = absoluteUrl(ajaxPath, this.site);
      try {
        var isMadaraAjax = CFG.template === "madara" || /ajax\/chapters/i.test(ajaxPath);
        var ajaxRes = await this.requestHtml(ajaxUrl, {
          method: isMadaraAjax ? "POST" : "GET",
          referer: url,
          headers: { "X-Requested-With": "XMLHttpRequest" },
          allowNotFound: true,
          allowSoftRetry: false
        });
        if (ajaxRes && ajaxRes.html) {
          var $ajax = load(ajaxRes.html);
          var ajaxChapters = this.extractChaptersFromDom($ajax, bookId);
          if (ajaxChapters.length > bestChapters.length) {
            bestChapters = ajaxChapters;
          }
        }
      } catch (e) {
        if (e && (e.status === 403 || e.status === 503) && bestChapters.length === 0) throw e;
      }
    }

    // Strategy B: Full catalog page fallback (e.g., /book/{id}/, /book/{id}/index.html, /indexlist/{id}/)
    var catalogCandidates = [];
    if (CFG.chapterCatalogFallbackPattern && (bookId || CFG.chapterCatalogFallbackPattern.includes("{novelPath}"))) {
      catalogCandidates.push(
        CFG.chapterCatalogFallbackPattern
          .replace(/\{id\}/g, bookId)
          .replace(/\{novelPath\}/g, path.replace(/\/?$/, "/"))
      );
    }
    if (bookId && CFG.template === "shuba69_twkan") {
      catalogCandidates.push("/book/" + bookId + "/index.html");
      catalogCandidates.push("/book/" + bookId + "/");
      catalogCandidates.push("/indexlist/" + bookId + "/");
    }
    $('a:contains("完整目錄"), a:contains("完整目录"), a:contains("查看全部"), a:contains("全部章節"), a:contains("全部章节"), dd.all a').each(function (_, el) {
      var h = $(el).attr("href");
      if (h) catalogCandidates.push(h);
    });

    var triedCatalog = {};
    for (var ci = 0; ci < catalogCandidates.length; ci++) {
      var candUrl = absoluteUrl(catalogCandidates[ci], this.site);
      if (!candUrl || triedCatalog[candUrl] || isSameUrl(candUrl, url)) continue;
      triedCatalog[candUrl] = true;
      if (bestChapters.length >= 25 && ci > 0) break;
      try {
        var catChapters = await this.fetchPaginatedChapters(candUrl, bookId, [], url);
        if (catChapters.length > bestChapters.length) {
          bestChapters = catChapters;
        }
      } catch (e) {
        if (e && (e.status === 403 || e.status === 503) && bestChapters.length === 0) throw e;
      }
    }
  }

  return {
    name: name,
    path: path,
    cover: cover,
    author: author || undefined,
    summary: summary || undefined,
    status: status,
    genres: genresArr.join(", "),
    chapters: this.finalizeChapters(bestChapters)
  };
};

TwkanPlugin.prototype.parseChapter = async function (chapterPath) {
  var path = normalizePath(chapterPath, this.site) || chapterPath;
  var url = this.resolveUrl(path, false);

  var rawHtml = "";
  if (CFG.template === "shuba69tw" || /69shuba\.tw/i.test(this.site)) {
    var visited = {};
    var curUrl = url;
    var parts = [];
    for (var pageIdx = 0; pageIdx < 12; pageIdx++) {
      if (!curUrl || visited[curUrl]) break;
      visited[curUrl] = true;
      var cRes = await this.requestHtml(curUrl, { referer: this.site + "/" });
      var $c = load(cRes.html);
      var encBytes = decryptShubaPagePayload($c);
      var nextUrl = "";
      if (encBytes) {
        var jsonStr = decodeUtf8Bytes(encBytes);
        try {
          var payload = JSON.parse(jsonStr);
          if (payload && Array.isArray(payload.c) && Array.isArray(payload.o)) {
            var assembled = "";
            for (var oi = 0; oi < payload.o.length; oi++) {
              assembled += payload.c[payload.o[oi]] || "";
            }
            if (assembled) parts.push(assembled);
          }
          var nextBtnText = $c("#pb_next").text().trim();
          if (payload && payload.n && (/下一頁|下一页/.test(nextBtnText) || /_\d+/.test(payload.n))) {
            nextUrl = absoluteUrl(payload.n, curUrl);
          }
        } catch (je) {}
      }
      if (parts.length === pageIdx) {
        var $fb = $c(CFG.chapterContentSelector).first();
        if (!$fb.length) $fb = $c("#nr1, article, main, body").first();
        var rm = CFG.chapterRemoveSelectors || [];
        for (var ri = 0; ri < rm.length; ri++) {
          try { $fb.find(rm[ri]).remove(); } catch (e) {}
        }
        parts.push($fb.html() || "");
      }
      if (!nextUrl) break;
      curUrl = nextUrl;
      await sleep(300);
    }
    rawHtml = parts.join("\n");
  } else {
    var res = await this.requestHtml(url, { referer: this.site + "/" });
    var $ = load(res.html);

    var $content = $(CFG.chapterContentSelector).first();
    if (!$content.length) {
      $content = $("article, main, body").first();
    }

    var removeSelectors = CFG.chapterRemoveSelectors || [];
    for (var i = 0; i < removeSelectors.length; i++) {
      try {
        $content.find(removeSelectors[i]).remove();
      } catch (e) {}
    }

    rawHtml = $content.html() || "";
  }

  var textWithBreaks = rawHtml
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<p[^>]*>/gi, "")
    .replace(/<div[^>]*>/gi, "");

  var $clean = load("<div>" + textWithBreaks + "</div>");
  var lines = $clean("div").first().text().split(/\r?\n/);
  var filterWords = CFG.chapterFilterWords || [];
  var paragraphs = [];

  for (var j = 0; j < lines.length; j++) {
    var line = lines[j].replace(/[\u00a0\u3000]+/g, " ").trim();
    if (!line) continue;
    var drop = false;
    for (var f = 0; f < filterWords.length; f++) {
      var w = filterWords[f];
      if (w && line.toLowerCase().includes(w.toLowerCase())) {
        if (line.length < 120) {
          drop = true;
          break;
        }
        line = line.split(w).join("").trim();
      }
    }
    if (!drop && line) {
      var escaped = line
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      paragraphs.push("<p>" + escaped + "</p>");
    }
  }

  if (paragraphs.length === 0) {
    throw new Error("Empty chapter content — try opening in WebView if protected: " + url);
  }

  return paragraphs.join("\n");
};

TwkanPlugin.prototype.resolveUrl = function (path) {
  if (!path) return this.site;
  return absoluteUrl(path, this.site);
};

exports.default = new TwkanPlugin();
