const liveStatus = document.getElementById("live-status");

function announce(message) {
  if (!liveStatus || !message) return;
  liveStatus.textContent = "";
  requestAnimationFrame(() => {
    liveStatus.textContent = message;
  });
}

function initPopoverFallback() {
  if (Object.hasOwn(HTMLElement.prototype, "popover")) {
    return true;
  }

  const openPopovers = new Set();

  function setOpen(el, open) {
    const currentlyOpen = el.classList.contains(":popover-open");
    if (currentlyOpen === open) return;
    el.classList.toggle(":popover-open", open);
    if (open) {
      openPopovers.add(el);
    } else {
      openPopovers.delete(el);
    }
    const ev = new Event("toggle");
    ev.newState = open ? "open" : "closed";
    ev.oldState = open ? "closed" : "open";
    el.dispatchEvent(ev);
  }

  HTMLElement.prototype.showPopover = function showPopover() {
    if (!this.hasAttribute("popover")) return;
    setOpen(this, true);
  };

  HTMLElement.prototype.hidePopover = function hidePopover() {
    setOpen(this, false);
  };

  HTMLElement.prototype.togglePopover = function togglePopover(force) {
    if (!this.hasAttribute("popover")) return false;
    const next = typeof force === "boolean" ? force : !this.classList.contains(":popover-open");
    setOpen(this, next);
    return next;
  };

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    const trigger = event.target.closest("[popovertarget]");
    if (trigger) {
      const targetId = trigger.getAttribute("popovertarget");
      const target = targetId ? document.getElementById(targetId) : null;
      if (target && target.hasAttribute("popover")) {
        const action = trigger.getAttribute("popovertargetaction") || "toggle";
        if (action === "show") target.showPopover();
        else if (action === "hide") target.hidePopover();
        else target.togglePopover();
        return;
      }
    }

    for (const pop of [...openPopovers]) {
      if (!pop.contains(event.target)) {
        pop.hidePopover();
      }
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    for (const pop of [...openPopovers]) {
      pop.hidePopover();
    }
  });

  return false;
}

function initNavbar(nativePopover) {
  const header = document.querySelector(".site-header");
  if (!header) return;

  const inner = header.querySelector(".header-inner");
  const siteMenu = document.getElementById("site-menu");
  const dropdownItem = header.querySelector(".nav-dropdown");
  const dropdownTrigger = dropdownItem ? dropdownItem.querySelector(".dropdown-trigger") : null;
  const dropdownList = document.getElementById("lang-menu");

  if (!inner || !siteMenu) return;

  let isWide = false;
  let lastHeaderWidth = 0;
  let hoverPreview = false;

  const isPopoverOpen = (el) => {
    if (!el || !el.hasAttribute("popover")) return false;
    return nativePopover ? el.matches(":popover-open") : el.classList.contains(":popover-open");
  };

  const safeShowPopover = (el, source) => {
    if (!el || !el.hasAttribute("popover") || isPopoverOpen(el)) return;
    try {
      if (source && nativePopover) {
        el.showPopover({ source });
      } else {
        el.showPopover();
      }
    } catch {
      try {
        el.showPopover();
      } catch {
        // Ignore if element is detached or already open
      }
    }
  };

  const safeHidePopover = (el) => {
    if (!el || !isPopoverOpen(el)) return;
    try {
      el.hidePopover();
    } catch {
      // Ignore if already closed
    }
  };

  const positionFallbackDropdown = () => {
    if (!isWide || !dropdownTrigger || !dropdownList) return;
    if (CSS.supports("position-area", "block-end")) return;

    const triggerRect = dropdownTrigger.getBoundingClientRect();
    const listRect = dropdownList.getBoundingClientRect();
    const gap = 8;
    let top = triggerRect.bottom + gap;
    if (top + listRect.height > window.innerHeight - gap) {
      top = Math.max(gap, triggerRect.top - listRect.height - gap);
    }
    const maxLeft = Math.max(gap, window.innerWidth - listRect.width - gap);
    const left = Math.min(Math.max(gap, triggerRect.right - listRect.width), maxLeft);
    dropdownList.style.top = `${Math.round(top)}px`;
    dropdownList.style.left = `${Math.round(left)}px`;
  };

  const syncLayout = () => {
    const wasMenuOpen = !isWide && isPopoverOpen(siteMenu);

    header.classList.add("is-measuring");
    header.classList.add("is-wide");
    siteMenu.removeAttribute("popover");

    if (dropdownList) {
      if (isPopoverOpen(dropdownList)) safeHidePopover(dropdownList);
      dropdownList.removeAttribute("popover");
      dropdownList.hidden = true;
    }

    const fitsWide = inner.scrollWidth <= inner.clientWidth + 1;
    isWide = fitsWide;
    hoverPreview = false;

    if (fitsWide) {
      header.classList.add("is-wide");
      siteMenu.removeAttribute("popover");
      if (dropdownList) {
        dropdownList.hidden = false;
        dropdownList.setAttribute("popover", "auto");
        dropdownList.style.top = "";
        dropdownList.style.left = "";
      }
    } else {
      header.classList.remove("is-wide");
      siteMenu.setAttribute("popover", "auto");
      if (dropdownList) {
        dropdownList.removeAttribute("popover");
        dropdownList.hidden = true;
        dropdownList.style.top = "";
        dropdownList.style.left = "";
      }
      if (wasMenuOpen) {
        safeShowPopover(siteMenu);
      }
    }

    if (dropdownTrigger) {
      dropdownTrigger.setAttribute("aria-expanded", "false");
    }

    lastHeaderWidth = header.clientWidth;

    requestAnimationFrame(() => {
      header.classList.remove("is-measuring");
    });
  };

  if (dropdownTrigger && dropdownList && dropdownItem) {
    dropdownTrigger.addEventListener("click", (event) => {
      if (!isWide) {
        const nextHidden = !dropdownList.hidden;
        dropdownList.hidden = nextHidden;
        dropdownTrigger.setAttribute("aria-expanded", String(!nextHidden));
        return;
      }

      if (hoverPreview) {
        hoverPreview = false;
        event.preventDefault();
      }
    });

    dropdownList.addEventListener("toggle", (event) => {
      if (!isWide) return;
      const open = event.newState === "open";
      dropdownTrigger.setAttribute("aria-expanded", String(open));
      if (!open) {
        hoverPreview = false;
      } else {
        positionFallbackDropdown();
      }
    });

    dropdownItem.addEventListener("pointerenter", (event) => {
      if (!isWide || event.pointerType === "touch") return;
      if (!window.matchMedia("(hover: hover)").matches) return;
      if (!isPopoverOpen(dropdownList)) {
        hoverPreview = true;
        safeShowPopover(dropdownList, dropdownTrigger);
      }
    });

    dropdownItem.addEventListener("pointerleave", (event) => {
      if (!isWide || event.pointerType === "touch") return;
      if (hoverPreview) {
        hoverPreview = false;
        safeHidePopover(dropdownList);
      }
    });

    dropdownItem.addEventListener("focusout", (event) => {
      if (!isWide || !event.relatedTarget) return;
      if (!dropdownItem.contains(event.relatedTarget) && isPopoverOpen(dropdownList)) {
        hoverPreview = false;
        safeHidePopover(dropdownList);
      }
    });
  }

  siteMenu.addEventListener("click", (event) => {
    if (isWide) return;
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor) {
      safeHidePopover(siteMenu);
    }
  });

  syncLayout();

  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      const currentWidth = header.clientWidth;
      if (isWide || currentWidth > lastHeaderWidth) {
        syncLayout();
      } else {
        lastHeaderWidth = currentWidth;
      }
    });
    observer.observe(header);
    observer.observe(siteMenu);
  } else {
    window.addEventListener("resize", syncLayout);
  }
}

function initSpecimenSwitcher() {
  const root = document.querySelector("[data-specimen-switcher]");
  if (!root) return;

  const tablist = root.querySelector('[role="tablist"]');
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = [...root.querySelectorAll("[data-specimen-panel]")];
  if (!tablist || tabs.length === 0 || panels.length === 0) return;

  tablist.hidden = false;

  for (const tab of tabs) {
    const panelId = tab.getAttribute("aria-controls");
    const panel = panelId ? document.getElementById(panelId) : null;
    if (panel) {
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
    }
  }

  const activateTab = (tab, { focus = false, notify = false } = {}) => {
    const targetId = tab.getAttribute("aria-controls");
    for (const item of tabs) {
      const selected = item === tab;
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
    }
    for (const panel of panels) {
      panel.hidden = panel.id !== targetId;
    }
    if (focus) tab.focus();
    if (notify) {
      announce(tab.dataset.announce || "");
    }
  };

  const defaultTab = tabs.find((tab) => tab.dataset.default === "true") || tabs[0];
  activateTab(defaultTab, { focus: false, notify: false });

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      activateTab(tab, { focus: false, notify: true });
    });

    tab.addEventListener("keydown", (event) => {
      const index = tabs.indexOf(tab);
      let nextIndex = -1;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;

      if (nextIndex !== -1) {
        event.preventDefault();
        activateTab(tabs[nextIndex], { focus: true, notify: true });
      }
    });
  }
}

function initCopyButtons() {
  const buttons = document.querySelectorAll("[data-copy-target]");
  if (buttons.length === 0) return;

  const fallbackCopy = (text) => {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    area.style.pointerEvents = "none";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  };

  for (const button of buttons) {
    let resetTimer = 0;
    const labelNode = button.querySelector("[data-copy-label]");
    const defaultLabel = button.dataset.labelCopy || (labelNode ? labelNode.textContent : "Copy");
    const copiedLabel = button.dataset.labelCopied || "Copied";
    const failedLabel = button.dataset.labelFailed || "Copy failed";

    button.addEventListener("click", async () => {
      const targetId = button.getAttribute("data-copy-target");
      const target = targetId ? document.getElementById(targetId) : null;
      if (!target) return;

      const text = target.textContent || "";
      let copied = false;

      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        try {
          await navigator.clipboard.writeText(text);
          copied = true;
        } catch {
          copied = fallbackCopy(text);
        }
      } else {
        copied = fallbackCopy(text);
      }

      window.clearTimeout(resetTimer);
      button.dataset.copied = copied ? "true" : "false";
      if (labelNode) {
        labelNode.textContent = copied ? copiedLabel : failedLabel;
      }
      announce(copied ? button.dataset.announceCopied : button.dataset.announceFailed);

      resetTimer = window.setTimeout(() => {
        button.dataset.copied = "false";
        if (labelNode) {
          labelNode.textContent = defaultLabel;
        }
      }, 2200);
    });
  }
}

const nativePopover = initPopoverFallback();
initNavbar(nativePopover);
initSpecimenSwitcher();
initCopyButtons();
