(function () {
  var storageKey = "axu:siteRecommendationSeen:v2";
  var recommendations = [
    {
      title: "Gratia PDF \u5de5\u5177",
      copy: "\u79c1\u5bc6\u3001\u672c\u5730\u5904\u7406\u7684\u5728\u7ebf PDF \u5de5\u5177\u3002",
      url: "https://gratia.top/"
    },
    {
      title: "Xyster AI \u5de5\u5177\u5bfc\u822a",
      copy: "\u573a\u666f\u9a71\u52a8\u7684 AI \u5de5\u5177\u5bfc\u822a\u3002",
      url: "https://xyster.xyz/"
    },
    {
      title: "Tourisain \u5b98\u65b9\u4e0b\u8f7d",
      copy: "OneNotes \u4e0e\u5fae\u7b80\u5e94\u7528\u4e0b\u8f7d\u5165\u53e3\u3002",
      url: "https://tourisain.cn/"
    },
    {
      title: "Aureate Tools",
      copy: "Aureate \u9879\u76ee\u5165\u53e3\u76ee\u5f55\u3002",
      url: "https://aureate.vip/"
    }
  ];

  if (window.__axuRecommendationModalStarted) return;
  window.__axuRecommendationModalStarted = true;

  function hasSeen() {
    try {
      return window.sessionStorage.getItem(storageKey) === "1";
    } catch (error) {
      return false;
    }
  }

  function markSeen() {
    try {
      window.sessionStorage.setItem(storageKey, "1");
    } catch (error) {}
  }

  function onReady(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback, { once: true });
      return;
    }

    callback();
  }

  function pickRecommendation() {
    return recommendations[Math.floor(Math.random() * recommendations.length)] || recommendations[0];
  }

  function hostName(url) {
    var link = document.createElement("a");
    link.href = url;
    return link.hostname.replace(/^www\./, "");
  }

  function createElement(tagName, className, text) {
    var node = document.createElement(tagName);
    if (className) node.className = className;
    if (typeof text === "string") node.textContent = text;
    return node;
  }

  onReady(function () {
    if (hasSeen() || !document.body) return;

    var recommendation = pickRecommendation();
    var modal = createElement("div", "recommendation-modal");
    var card = createElement("div", "recommendation-card");
    var closeButton = createElement("button", "recommendation-close", "\u00d7");
    var kicker = createElement("p", "recommendation-kicker", "\u63a8\u8350\u7f51\u7ad9");
    var title = createElement("h2", "", recommendation.title);
    var copy = createElement("p", "recommendation-copy", recommendation.copy);
    var link = createElement("a", "recommendation-link", "\u8bbf\u95ee " + hostName(recommendation.url));
    var skipButton = createElement("button", "recommendation-skip", "\u8df3\u8fc7");
    var removeKeydown = function () {};

    modal.id = "siteRecommendationModal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "recommendationTitle");
    modal.setAttribute("aria-describedby", "recommendationCopy");

    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "\u8df3\u8fc7\u63a8\u8350");
    title.id = "recommendationTitle";
    copy.id = "recommendationCopy";
    link.href = recommendation.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    skipButton.type = "button";

    function closeModal() {
      modal.classList.remove("is-open");
      document.body.classList.remove("recommendation-modal-open");
      removeKeydown();

      window.setTimeout(function () {
        if (modal.parentNode) modal.parentNode.removeChild(modal);
      }, 170);
    }

    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });

    closeButton.addEventListener("click", closeModal);
    skipButton.addEventListener("click", closeModal);

    function handleKeydown(event) {
      if (event.key === "Escape") closeModal();
    }

    removeKeydown = function () {
      document.removeEventListener("keydown", handleKeydown);
    };

    card.appendChild(closeButton);
    card.appendChild(kicker);
    card.appendChild(title);
    card.appendChild(copy);
    card.appendChild(link);
    card.appendChild(skipButton);
    modal.appendChild(card);
    document.addEventListener("keydown", handleKeydown);
    document.body.appendChild(modal);
    markSeen();

    window.requestAnimationFrame(function () {
      modal.classList.add("is-open");
      document.body.classList.add("recommendation-modal-open");
      skipButton.focus();
    });
  });
})();
