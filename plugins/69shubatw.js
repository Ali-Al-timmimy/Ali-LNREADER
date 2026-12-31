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
  "id": "69shubatw",
  "name": "69書吧 (69shuba.tw)",
  "site": "https://69shuba.tw",
  "version": "1.0.0",
  "iconUrl": "https://69shuba.tw/favicon.ico",
  "lang": "中文, 汉语, 漢語",
  "template": "shuba69_twkan",
  "charset": "auto",
  "cloudflareMode": "auto_then_webview",
  "userAgent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  "popularUrlPattern": "{site}/novels/hot",
  "latestUrlPattern": "{site}/novels/newhot_{page}.html",
  "categoryUrlPattern": "{site}/novels/class/{category}_{page}.html",
  "rankUrlPattern": "{site}/novels/{sort}",
  "fullUrlPattern": "{site}/novels/full",
  "searchUrl": "{site}/search",
  "searchMethod": "POST",
  "searchQueryParam": "searchkey",
  "searchExtraParams": "searchtype=all",
  "novelPathPattern": "/book/{id}.html",
  "chapterAjaxPattern": "/ajax_novels/chapterlist/{id}.html",
  "chapterCatalogFallbackPattern": "/book/{id}/",
  "listItemSelector": ".newbox ul li, .mybox ul li, #article_list_content li, ul.book_list li, .book-coverlist, .search-list li, .list_box li",
  "listTitleSelector": "h3 a, .newnav h3 a, .bookname a, h4.name a, h4.name, a.name, a[title]",
  "listLinkSelector": "h3 a, .newnav h3 a, .bookname a, a.imgbox, a.cover, a[href*=\"/book/\"]",
  "listCoverSelector": "img",
  "novelTitleSelector": ".booknav2 h1, .bookinfo h1, .booklib h1, h1",
  "novelAuthorSelector": ".booknav2 p a[href*=\"author\"], .booknav2 p:contains(\"作者\"), .caption-bookinfo p a, .author a, meta[property=\"og:novel:author\"]",
  "novelCoverSelector": ".bookimg2 img, .bookimg img, div.cover img, meta[property=\"og:image\"]",
  "novelSummarySelector": ".navtxt, #bookIntro, #intro, meta[property=\"og:description\"]",
  "novelStatusSelector": ".booknav2 p, .caption-bookinfo, .bookinfo, meta[property=\"og:novel:status\"]",
  "novelGenresSelector": ".booknav2 p a[href*=\"class\"], .booknav2 p a[href*=\"sort\"], meta[property=\"og:novel:category\"]",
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
  "chapterLinkSelector": "ul li a, #catalog ul li a, .catalog ul li a, .mu_contain ul li a, dl.panel-chapterlist dd a, dl dd a, span.ch-item",
  "chapterNextPageSelector": "a:contains(\"下一頁\"), a:contains(\"下一页\"), .listpage a.onclick",
  "reverseChapters": "auto",
  "chapterContentSelector": ".txtnav, #txtcontent, #content, #chaptercontent, .content",
  "chapterRemoveSelectors": [
    "script",
    "style",
    "ins",
    ".txtinfo",
    ".bottom-ad",
    ".contentadv",
    ".hide720",
    ".page1",
    ".ad",
    ".ads",
    "h1"
  ],
  "chapterFilterWords": [
    "69書吧",
    "69书吧",
    "69shuba",
    "記住網址",
    "最新網址",
    "本章未完",
    "請記住本站",
    "报错章节",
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

function Site69shubatwPlugin() {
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
    "label": "الترتيب / القائمة (排行)",
    "value": "hot",
    "options": [
      {
        "label": "الأكثر قراءة (熱門榜)",
        "value": "hot"
      },
      {
        "label": "المكتملة (完本小說)",
        "value": "full"
      },
      {
        "label": "الأحدث (最新入庫)",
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
        "label": "خيال وسحر (玄幻魔法)",
        "value": "1"
      },
      {
        "label": "شيانشيا وووشيا (修真武俠)",
        "value": "2"
      },
      {
        "label": "رومانسية (言情小說)",
        "value": "3"
      },
      {
        "label": "تاريخي وعسكري (歷史軍事)",
        "value": "4"
      },
      {
        "label": "ألعاب ورياضة (遊戲競技)",
        "value": "5"
      },
      {
        "label": "خيال علمي (科幻空間)",
        "value": "6"
      },
      {
        "label": "تشويق ورعب (懸疑驚悚)",
        "value": "7"
      },
      {
        "label": "فانفيكشن (同人小說)",
        "value": "8"
      },
      {
        "label": "إداري وحياة (官場職場)",
        "value": "9"
      },
      {
        "label": "انتقال لعوالم (穿越架空)",
        "value": "10"
      },
      {
        "label": "مدرسي وشبابي (青春校園)",
        "value": "11"
      },
      {
        "label": "أخرى (其他類型)",
        "value": "12"
      }
    ],
    "type": FilterTypes.Picker
  }
};
}

Site69shubatwPlugin.prototype.buildHeaders = function (extra, referer) {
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

Site69shubatwPlugin.prototype.requestHtml = async function (url, options) {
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
  var lastErr = null;

  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      var res = await fetchApi(url, fetchInit);
      var buffer = await res.arrayBuffer();
      var ct = res.headers && typeof res.headers.get === "function" ? res.headers.get("content-type") : "";
      var html = decodeHtmlBytes(buffer, ct);
      var finalUrl = res.url || url;

      if (isChallengeHtml(html, res.status)) {
        if (typeof fetchLib.fetchViaWebview === "function" && typeof window !== "undefined") {
          var wv = await fetchLib.fetchViaWebview(url, { timeoutMs: 25000, settleMs: 1200 });
          if (wv && wv.ok && wv.html && !isChallengeHtml(wv.html, 200)) {
            return { html: wv.html, finalUrl: url, status: 200 };
          }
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

Site69shubatwPlugin.prototype.parseNovelListFromHtml = function (html) {
  var self = this;
  var $ = load(html);
  var results = [];
  var seen = {};

  function addItem(name, rawHref, rawCover) {
    var cleanName = String(name || "").replace(/\s+/g, " ").trim();
    var path = normalizePath(rawHref, self.site);
    if (!cleanName || !path) return;
    if (/\/(class|rank|full|hot|newhot|search|login|register|history|user|author|top)\b/i.test(path) && !/\/book\/\d+|\/novel\/[^/]+|\/series\/[^/]+/i.test(path)) {
      return;
    }
    if (seen[path]) return;
    seen[path] = true;
    var cover = rawCover ? absoluteUrl(rawCover, self.site) : undefined;
    results.push({ name: cleanName, path: path, cover: cover });
  }

  var items = $(CFG.listItemSelector);
  items.each(function (_, el) {
    var $el = $(el);
    var $link = $el.find(CFG.listLinkSelector).first();
    var href = $link.attr("href") || $el.attr("href");
    var $titleEl = $el.find(CFG.listTitleSelector).first();
    var title = $titleEl.attr("title") || $titleEl.text() || $link.attr("title") || $link.text();
    var $img = $el.find(CFG.listCoverSelector).first();
    var cover = $img.attr("data-src") || $img.attr("data-original") || $img.attr("data-lazy-src") || $img.attr("src");
    addItem(title, href, cover);
  });

  if (results.length === 0) {
    $('a[href*="/book/"], a[href*="/novel/"], a[href*="/series/"]').each(function (_, el) {
      var $a = $(el);
      var href = $a.attr("href") || "";
      if (!/\/(book|novel|series)\/[a-zA-Z0-9_-]+(?:\.html|\/)?$/i.test(href.replace(self.site, ""))) return;
      var title = $a.attr("title") || $a.find("img").attr("alt") || $a.text();
      var img = $a.find("img").first();
      var cover = img.attr("data-src") || img.attr("data-original") || img.attr("src");
      if (title && title.trim().length > 1) {
        addItem(title, href, cover);
      }
    });
  }

  return results;
};

Site69shubatwPlugin.prototype.parseSingleNovelCard = function (html, fallbackPath) {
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

Site69shubatwPlugin.prototype.extractChaptersFromDom = function ($, bookId) {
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

Site69shubatwPlugin.prototype.fetchPaginatedChapters = async function (startUrl, bookId, initialChapters, referer) {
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

Site69shubatwPlugin.prototype.finalizeChapters = function (chapters) {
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

Site69shubatwPlugin.prototype.buildPopularUrl = function (pageNo, showLatestNovels, filters) {
  var page = pageNo || 1;
  var sortVal = filters && filters.sort ? String(filters.sort.value || "") : "";
  var catVal = filters && filters.category ? String(filters.category.value || "") : "";

  var tpl = "";
  if (showLatestNovels) {
    tpl = CFG.latestUrlPattern || CFG.popularUrlPattern;
  } else if (catVal && catVal !== "0" && catVal !== "all" && catVal !== "none") {
    tpl = CFG.categoryUrlPattern || CFG.popularUrlPattern;
  } else if (sortVal === "full" && CFG.fullUrlPattern) {
    tpl = CFG.fullUrlPattern;
  } else if (sortVal === "newhot" && CFG.latestUrlPattern) {
    tpl = CFG.latestUrlPattern;
  } else if (sortVal && sortVal !== "hot" && sortVal !== "popular" && CFG.rankUrlPattern) {
    tpl = CFG.rankUrlPattern;
  } else {
    tpl = CFG.popularUrlPattern;
  }

  var url = tpl
    .replace(/\{site\}/g, this.site)
    .replace(/\{page\}/g, String(page))
    .replace(/\{category\}/g, encodeURIComponent(catVal || "0"))
    .replace(/\{sort\}/g, encodeURIComponent(sortVal || "hot"));

  if (page > 1 && !tpl.includes("{page}")) {
    if (/\/novels\/(hot|full)\/?$/i.test(url)) {
      url = url.replace(/\/?$/, "") + "/" + page + ".html";
    } else {
      url += (url.includes("?") ? "&" : "?") + "page=" + page;
    }
  }
  return url;
};

Site69shubatwPlugin.prototype.popularNovels = async function (pageNo, options) {
  var opts = options || {};
  var url = this.buildPopularUrl(pageNo, Boolean(opts.showLatestNovels), opts.filters);
  var res = await this.requestHtml(url, { referer: this.site + "/" });
  return this.parseNovelListFromHtml(res.html);
};

Site69shubatwPlugin.prototype.searchNovels = async function (searchTerm, pageNo) {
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

Site69shubatwPlugin.prototype.parseNovel = async function (novelPath) {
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
  var coverRaw = coverEl.attr("content") || coverEl.attr("data-src") || coverEl.attr("data-original") || coverEl.attr("src");
  var cover = coverRaw ? absoluteUrl(coverRaw, this.site) : undefined;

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
      // Do not fail whole novel if AJAX endpoint is absent; fall through to catalog fallback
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
    catalogCandidates.push("/book/" + bookId + "/");
    catalogCandidates.push("/book/" + bookId + "/index.html");
    catalogCandidates.push("/indexlist/" + bookId + "/");
  }
  // Check explicit "full catalog" links on the page
  $('a:contains("完整目錄"), a:contains("完整目录"), a:contains("查看全部"), a:contains("全部章節"), a:contains("全部章节"), dd.all a').each(function (_, el) {
    var h = $(el).attr("href");
    if (h) catalogCandidates.push(h);
  });

  var triedCatalog = {};
  for (var ci = 0; ci < catalogCandidates.length; ci++) {
    var candUrl = absoluteUrl(catalogCandidates[ci], this.site);
    if (!candUrl || triedCatalog[candUrl] || isSameUrl(candUrl, url)) continue;
    triedCatalog[candUrl] = true;
    // Skip extra catalog requests if AJAX already returned a large complete list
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

Site69shubatwPlugin.prototype.parseChapter = async function (chapterPath) {
  var path = normalizePath(chapterPath, this.site) || chapterPath;
  var url = this.resolveUrl(path, false);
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

  var rawHtml = $content.html() || "";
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

Site69shubatwPlugin.prototype.resolveUrl = function (path) {
  if (!path) return this.site;
  return absoluteUrl(path, this.site);
};

exports.default = new Site69shubatwPlugin();
