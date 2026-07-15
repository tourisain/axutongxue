(function () {
  var readyCallbacks = [];
  var ready = false;

  function onReady(callback) {
    if (ready || document.readyState === "interactive" || document.readyState === "complete") {
      callback();
      return;
    }
    readyCallbacks.push(callback);
  }

  document.addEventListener("DOMContentLoaded", function () {
    ready = true;
    while (readyCallbacks.length) {
      readyCallbacks.shift()();
    }
  });

  function getQueryParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name) || "";
    } catch (error) {
      return "";
    }
  }

  function setPageSearchQuery(value) {
    if (!window.history || !window.history.replaceState) return;
    try {
      var url = new URL(window.location.href);
      if (value) {
        url.searchParams.set("q", value);
      } else {
        url.searchParams.delete("q");
      }
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (error) {}
  }

  function getSearchInput() {
    return document.getElementById("fwtext");
  }

  function ensureLocalSearchMode() {
    var siteSearch = document.getElementById("find_site_search");
    if (siteSearch) {
      siteSearch.checked = false;
    }
    var pageRadio = document.querySelector('input[name="search_type"][value="page"]');
    if (pageRadio) {
      pageRadio.checked = true;
    }
  }

  function runPageSearch(value) {
    if (!value || typeof window.show !== "function" || typeof window.findit !== "function") return;
    window.show();
    ensureLocalSearchMode();
    var input = getSearchInput();
    if (!input) return;
    input.value = value;
    window.findit(1);
  }

  function enhanceExternalSearchEncoding() {
    if (typeof window.findit !== "function" || window.findit.__axuEnhanced) return;
    var originalFindit = window.findit;
    window.findit = function (dir) {
      var input = getSearchInput();
      var siteSearch = document.getElementById("find_site_search");
      var value = input ? input.value.trim() : "";

      if (siteSearch && siteSearch.checked) {
        if (!value) {
          var msg = document.getElementById("find_msg");
          if (msg) msg.textContent = "请输入关键词";
          return;
        }
        window.open("https://data.newrank.cn/m/s.html?s=OyowODQ2KTxLQA&k=" + encodeURIComponent(value), "coolfind");
        return;
      }

      var result = originalFindit.call(this, dir);
      setPageSearchQuery(value);
      return result;
    };
    window.findit.__axuEnhanced = true;
  }

  function enhanceSearchButtonState() {
    var input = getSearchInput();
    if (!input) return;
    input.setAttribute("autocomplete", "off");
    input.setAttribute("enterkeyhint", "search");
    input.setAttribute("aria-label", "搜索AXU资源导航");
  }

  onReady(function () {
    enhanceExternalSearchEncoding();
    enhanceSearchButtonState();

    var query = (getQueryParam("q") || getQueryParam("keyword")).trim();
    if (query) {
      setTimeout(function () {
        runPageSearch(query);
      }, 0);
    }
  });
})();
