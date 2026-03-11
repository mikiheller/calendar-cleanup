(function () {
  "use strict";

  const PROCESSED_ATTR = "data-cal-cleanup";
  const STRIPE_CLASS = "cal-cleanup-striped";
  const HIDDEN_CLASS = "cal-cleanup-hidden";

  let debounceTimer = null;

  function getEventElements() {
    return document.querySelectorAll("[data-eventid]");
  }

  function extractEventInfo(el) {
    const aria = el.getAttribute("aria-label") || "";
    const eventId = el.getAttribute("data-eventid") || "";

    const title = extractTitle(el, aria);
    const timeKey = extractTimeKey(el, aria);
    const color = extractColor(el);

    return { el, title, timeKey, color, eventId, aria };
  }

  function extractTitle(el, aria) {
    // aria-label often starts with "Event Title, Date, Time"
    // Try to get just the title portion
    if (aria) {
      const parts = aria.split(",");
      if (parts.length > 1) {
        return parts[0].trim().toLowerCase();
      }
    }

    // Fallback: find the deepest text content that looks like a title
    const spans = el.querySelectorAll("span");
    for (const span of spans) {
      const text = span.textContent.trim();
      if (text && !text.match(/^\d{1,2}(:\d{2})?\s*(am|pm|AM|PM)?$/)) {
        return text.toLowerCase();
      }
    }

    return el.textContent.trim().toLowerCase().slice(0, 60);
  }

  function extractTimeKey(el, aria) {
    // Try to find a time range from the aria label or text
    const timeMatch = aria.match(
      /(\d{1,2}(?::\d{2})?\s*(?:am|pm|AM|PM)?\s*(?:to|–|-)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm|AM|PM)?)/
    );
    if (timeMatch) return timeMatch[1].toLowerCase().replace(/\s+/g, "");

    // Try to extract from data-eventchip
    const chip = el.closest("[data-eventchip]");
    if (chip) {
      const chipData = chip.getAttribute("data-eventchip");
      if (chipData) return chipData;
    }

    // Try to get the column (day) from position
    const rect = el.getBoundingClientRect();
    const dayCol = Math.round(rect.left);

    // Find time text inside the element
    const text = el.textContent;
    const innerTime = text.match(
      /(\d{1,2}(?::\d{2})?\s*(?:am|pm|AM|PM)?)/i
    );
    if (innerTime) return `${dayCol}-${innerTime[1].toLowerCase()}`;

    return `${dayCol}-${Math.round(rect.top)}`;
  }

  function extractColor(el) {
    // Walk up to find the colored element
    let node = el;
    for (let i = 0; i < 5; i++) {
      if (!node) break;
      const bg = getComputedStyle(node).backgroundColor;
      if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
        return bg;
      }
      node = node.parentElement;
    }

    // Try inner colored elements
    const inner = el.querySelector('[style*="background"]');
    if (inner) {
      return getComputedStyle(inner).backgroundColor;
    }

    // Check for border-color as calendar indicator
    const bordered = el.querySelector('[style*="border"]');
    if (bordered) {
      return getComputedStyle(bordered).borderColor || getComputedStyle(bordered).borderLeftColor;
    }

    return "";
  }

  function buildDuplicateGroups(events) {
    const groups = new Map();

    for (const info of events) {
      if (!info.title) continue;

      // Key by title + approximate time
      const key = `${info.title}|||${info.timeKey}`;

      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(info);
    }

    return groups;
  }

  function colorToRgb(colorStr) {
    const m = colorStr.match(
      /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/
    );
    if (m) return { r: +m[1], g: +m[2], b: +m[3] };
    return null;
  }

  function rgbToHex(r, g, b) {
    return (
      "#" +
      [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")
    );
  }

  function applyStripedStyle(keepEl, colors) {
    const uniqueColors = [...new Set(colors)].map(colorToRgb).filter(Boolean);
    if (uniqueColors.length < 2) return;

    const hex1 = rgbToHex(uniqueColors[0].r, uniqueColors[0].g, uniqueColors[0].b);
    const hex2 = rgbToHex(uniqueColors[1].r, uniqueColors[1].g, uniqueColors[1].b);

    keepEl.classList.add(STRIPE_CLASS);
    keepEl.style.setProperty("--cal-stripe-color1", hex1);
    keepEl.style.setProperty("--cal-stripe-color2", hex2);
  }

  function processDuplicates() {
    const allEls = getEventElements();
    if (allEls.length === 0) return;

    // Reset previously processed elements
    document.querySelectorAll(`.${HIDDEN_CLASS}`).forEach((el) => {
      el.classList.remove(HIDDEN_CLASS);
      el.style.display = "";
    });
    document.querySelectorAll(`.${STRIPE_CLASS}`).forEach((el) => {
      el.classList.remove(STRIPE_CLASS);
      el.style.removeProperty("--cal-stripe-color1");
      el.style.removeProperty("--cal-stripe-color2");
    });

    const events = Array.from(allEls).map(extractEventInfo);
    const groups = buildDuplicateGroups(events);

    for (const [, group] of groups) {
      if (group.length < 2) continue;

      // Only collapse if the events have different colors (i.e. from different calendars)
      const uniqueColors = [
        ...new Set(group.map((e) => e.color).filter(Boolean)),
      ];
      if (uniqueColors.length < 2) continue;

      // Keep the first, hide the rest
      const keep = group[0];
      const colors = group.map((e) => e.color).filter(Boolean);

      applyStripedStyle(keep.el, colors);

      for (let i = 1; i < group.length; i++) {
        group[i].el.classList.add(HIDDEN_CLASS);
        group[i].el.style.display = "none";
      }
    }
  }

  function scheduleProcess() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(processDuplicates, 300);
  }

  // Run on load
  scheduleProcess();

  // Watch for DOM changes (navigation, expanding events, etc.)
  const observer = new MutationObserver((mutations) => {
    let shouldProcess = false;
    for (const m of mutations) {
      if (m.addedNodes.length > 0 || m.removedNodes.length > 0) {
        shouldProcess = true;
        break;
      }
      if (
        m.type === "attributes" &&
        (m.attributeName === "data-eventid" || m.attributeName === "style")
      ) {
        shouldProcess = true;
        break;
      }
    }
    if (shouldProcess) scheduleProcess();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-eventid", "style", "class"],
  });

  console.log("[Calendar Cleanup] Extension loaded — watching for duplicate events.");
})();
