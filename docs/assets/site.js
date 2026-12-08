(function () {
  // Collapsible menus on small screens
  function collapsible(buttonSelector, target) {
    var button = document.querySelector(buttonSelector);
    if (!button || !target) return;
    button.hidden = false;
    target.classList.add("is-collapsible");
    button.addEventListener("click", function () {
      var open = target.classList.toggle("is-open");
      button.setAttribute("aria-expanded", open);
    });
  }
  collapsible(".nav-toggle", document.getElementById("site-nav"));
  collapsible(".sidebar-toggle", document.getElementById("doc-nav"));

  // Keep the current page visible in a long sidebar
  var sidebar = document.querySelector(".sidebar");
  var current = sidebar && sidebar.querySelector("nav a[aria-current]");
  if (current && sidebar.scrollHeight > sidebar.clientHeight) {
    sidebar.scrollTop = current.offsetTop - sidebar.clientHeight / 2;
  }

  // Copy button on code blocks
  if (navigator.clipboard) {
    [].forEach.call(document.querySelectorAll(".prose pre"), function (pre) {
      var box = document.createElement("div");
      box.className = "code";
      pre.parentNode.insertBefore(box, pre);
      box.appendChild(pre);
      var button = document.createElement("button");
      button.type = "button";
      button.className = "copy";
      button.textContent = "Copy";
      button.addEventListener("click", function () {
        navigator.clipboard.writeText(pre.textContent.replace(/\n$/, "")).then(function () {
          button.textContent = "Copied";
          setTimeout(function () { button.textContent = "Copy"; }, 1500);
        });
      });
      box.appendChild(button);
    });
  }

  // Downloads of the builds for computers: <ul class="downloads"><li data-device="id">Label</li></ul>.
  // The manifest firmware/<folder>/<id>.json of the CDN names the zip of the build.
  // Develop reads the snapshot folder while it only gets the builds of main (see Release Channels).
  var cdn = "https://cdn.tactilityproject.org/firmware/";
  var channels = [["stable", "Stable"], ["beta", "Beta"], ["snapshot", "Develop"]];
  // The visitor's own format for numbers and dates
  var locales = (navigator.languages || [navigator.language]).filter(Boolean);
  var sizeFormat = new Intl.NumberFormat(locales, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var dateFormat = new Intl.DateTimeFormat(locales, { dateStyle: "medium" });
  function size(bytes) {
    return sizeFormat.format(bytes / 1048576) + " MB";
  }
  function details(manifest) {
    var parts = [size(manifest.size)];
    if (manifest.created) parts.push(dateFormat.format(new Date(manifest.created * 1000)));
    return parts.join(", ");
  }
  [].forEach.call(document.querySelectorAll(".downloads [data-device]"), function (item) {
    var links = document.createElement("span");
    links.className = "downloads-links";
    item.appendChild(links);
    channels.forEach(function (channel) {
      var entry = document.createElement("span");
      entry.textContent = channel[1] + ": …";
      links.appendChild(entry);
      fetch(cdn + channel[0] + "/" + item.dataset.device + ".json")
        .then(function (response) {
          if (!response.ok) throw new Error(response.status);
          return response.json();
        })
        .then(function (manifest) {
          var link = document.createElement("a");
          link.href = cdn + channel[0] + "/" + manifest.file;
          link.textContent = manifest.version + " (" + details(manifest) + ")";
          link.title = "SHA-256: " + manifest.sha256;
          entry.textContent = channel[1] + ": ";
          entry.appendChild(link);
        })
        .catch(function () {
          entry.textContent = channel[1] + ": not available";
          entry.className = "unavailable";
        });
    });
  });

  // Search in the pages of one version, with the Pagefind index of the build
  var search = document.querySelector(".search");
  if (!search) return;
  var input = search.querySelector("input");
  var panel = search.querySelector(".search-results");
  var version = search.dataset.version;
  var pagefind;
  search.hidden = false;

  function load() {
    if (!pagefind) {
      pagefind = import("/pagefind/pagefind.js").then(function (module) {
        module.init();
        return module;
      });
    }
    return pagefind;
  }

  function message(text) {
    var p = document.createElement("p");
    p.textContent = text;
    panel.replaceChildren(p);
    panel.hidden = false;
  }

  function show(items) {
    if (!items.length) return message("No results in " + version + ".");
    panel.replaceChildren.apply(panel, items.map(function (item) {
      var link = document.createElement("a");
      link.href = item.url;
      var title = document.createElement("strong");
      title.textContent = item.title;
      var excerpt = document.createElement("span");
      excerpt.innerHTML = item.excerpt; // escaped text with <mark> from Pagefind
      link.append(title, excerpt);
      return link;
    }));
    panel.hidden = false;
  }

  input.addEventListener("focus", function () {
    load().catch(function () {});
    if (input.value.trim() && panel.childNodes.length) panel.hidden = false;
  });

  input.addEventListener("input", function () {
    var query = input.value.trim();
    if (!query) {
      panel.hidden = true;
      return;
    }
    load()
      .then(function (module) {
        return module.debouncedSearch(query, { filters: { version: version } }, 150);
      })
      .then(function (result) {
        if (!result) return; // a newer search replaced this one
        return Promise.all(result.results.slice(0, 8).map(function (r) { return r.data(); })).then(function (pages) {
          if (input.value.trim() !== query) return;
          var items = [];
          pages.forEach(function (page) {
            // One entry per matching section of a page, at most 3 per page
            var sections = page.sub_results.slice(0, 3);
            sections.forEach(function (section) {
              var title = section.title === page.meta.title ? page.meta.title : page.meta.title + " › " + section.title;
              items.push({ url: section.url, title: title, excerpt: section.excerpt });
            });
          });
          show(items.slice(0, 12));
        });
      })
      .catch(function () {
        message("Search isn't available.");
      });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      panel.hidden = true;
      if (document.activeElement === input) input.blur();
    } else if (event.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      event.preventDefault();
      input.focus();
    }
  });
  document.addEventListener("click", function (event) {
    if (!search.contains(event.target)) panel.hidden = true;
  });
})();
