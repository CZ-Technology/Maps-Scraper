document.addEventListener("DOMContentLoaded", function () {
  const e = document.getElementById("extract"),
    t = document.getElementById("clearResults"),
    n = document.getElementById("results"),
    a = document.getElementById("scrapeAllPages"),
    o = document.getElementById("paginationWarning"),
    s = document.getElementById("themeToggle");
  let i = null,
    r = !1;
  const l = e.innerHTML;
  function d() {
    (e.classList.remove("btn-danger"),
      e.classList.add("btn-primary"),
      (e.innerHTML = l),
      e.setAttribute("aria-label", "Start extraction"),
      (e.disabled = !1));
  }
  a.addEventListener("change", function () {
    this.checked
      ? ((o.style.display = "flex"),
        setTimeout(() => {
          o.style.display = "none";
        }, 5e3))
      : (o.style.display = "none");
  });
  let c = null,
    u = "asc",
    m = [],
    p = [],
    g = "business-data",
    b = "table",
    y = "",
    h = [],
    f = null,
    v = null,
    w = null,
    E = null,
    L = null;
  function k(e, t, n, a = null, o = null) {
    const s = document.getElementById("toastContainer");
    if (!s) return;
    const i = "toast-" + Date.now(),
      r = document.createElement("div");
    if (
      ((r.id = i),
      (r.className = `toast toast-${e}`),
      (r.innerHTML = `\n      <span class="material-symbols-outlined toast-icon">${{ success: "check_circle", error: "error", info: "info" }[e] || "info"}</span>\n      <div class="toast-content">\n        <div class="toast-title">${xe(t)}</div>\n        <div class="toast-message">${xe(n)}</div>\n        ${a ? `<button class="toast-action" data-action="toast-action">${xe(a)}</button>` : ""}\n      </div>\n      <button class="toast-close" aria-label="Dismiss notification">\n        <span class="material-symbols-outlined">close</span>\n      </button>\n    `),
      r.querySelector(".toast-close").addEventListener("click", () => {
        x(i);
      }),
      a && o)
    ) {
      const e = r.querySelector(".toast-action");
      e &&
        e.addEventListener("click", () => {
          (o(), x(i));
        });
    }
    (s.appendChild(r),
      setTimeout(() => {
        x(i);
      }, 5e3));
  }
  function x(e) {
    const t = document.getElementById(e);
    t &&
      (t.classList.add("toast-hiding"),
      setTimeout(() => {
        t.remove();
      }, 300));
  }
  let I = "";
  const T = document.getElementById("signOutButton");
  async function S() {
    return window.supabaseConfig.anonKey;
  }
  async function C() {
    if (w)
      try {
        const e = await S();
        if (!e)
          return (
            console.log("No ID token available for loading lists"),
            void B()
          );
        v = e;
        const t = await window.ListsAPI.getUserLists(e, w);
        ((h = t), console.log("Loaded user lists:", h.length), P(), B());
      } catch (e) {
        (console.error("Error loading user lists:", e), B());
      }
  }
  async function A() {
    const e = document.getElementById("dailyUsageIndicator"),
      t = document.getElementById("dailyUsageText");
    if (e && t && w)
      try {
        const n = await S();
        if (!n) return void (t.textContent = "-- / -- today");
        const a = await window.ListsAPI.getDailyUsage(n, w),
          o = await window.ListsAPI.getDailyItemLimit(n),
          s = a.itemsAddedToday,
          i = a.remaining;
        ((t.textContent = `${s.toLocaleString()} / ${o.toLocaleString()} today`),
          e.classList.remove("near-limit", "at-limit"),
          0 === i
            ? e.classList.add("at-limit")
            : i < 0.2 * o && e.classList.add("near-limit"));
      } catch (e) {
        (console.error("Error fetching daily usage:", e),
          (t.textContent = "-- / -- today"));
      }
  }
  (T && T.setAttribute("hidden", ""), (w = window.supabaseConfig.userId));
  C();
  A();
  const $ = {};
  function B() {
    const e = document.getElementById("savedListsContent"),
      t = document.getElementById("savedListsCount"),
      n = document.getElementById("savedListsLoading");
    if (!e) return;
    if (
      (t && (t.textContent = h.length > 0 ? `(${h.length})` : ""),
      n && (n.style.display = "none"),
      0 === h.length)
    )
      return void (e.innerHTML =
        '\n        <div class="saved-lists-empty">\n          <span class="material-symbols-outlined">folder_off</span>\n          <p>No saved lists yet. Lists are stored only in this browser.</p>\n        </div>\n      ');
    const a = h
      .map((e) => {
        const t = new Date(e.createdAt).toLocaleDateString(),
          n = new Date(e.expiresAt).toLocaleDateString();
        return `\n        <div class="list-accordion-item" data-list-id="${e.listId}">\n          <div class="list-accordion-header" data-list-id="${e.listId}" data-list-name="${xe(e.name)}">\n            <div class="list-accordion-toggle">\n              <span class="material-symbols-outlined">chevron_right</span>\n            </div>\n            <div class="list-accordion-info">\n              <div class="list-accordion-name">${xe(e.name)}</div>\n              <div class="list-accordion-meta">\n                <span><span class="material-symbols-outlined">inventory_2</span> ${e.itemCount} items</span>\n                <span><span class="material-symbols-outlined">event</span> ${t}</span>\n              </div>\n              ${e.runInfo ? `<div class="list-accordion-meta"><span>${xe(e.runInfo)}</span></div>` : ""}\n            </div>\n            <div class="list-accordion-actions" onclick="event.stopPropagation();">\n                <button class="btn-icon" title="Completar perfis" aria-label="Completar perfis" data-action="complete-profiles" data-list-id="${e.listId}">\n                  <span class="material-symbols-outlined">fact_check</span>\n                </button>\n                <button class="btn-icon" title="Exportar para o CRM" aria-label="Exportar para o CRM" data-action="export-crm" data-list-id="${e.listId}">\n                  <span class="material-symbols-outlined">contacts</span>\n                </button>\n              <div class="accordion-export-dropdown">\n                <button class="btn-icon" title="Export list" data-action="export-toggle" data-list-id="${e.listId}">\n                  <span class="material-symbols-outlined">download</span>\n                </button>\n                <div class="accordion-export-menu" data-list-id="${e.listId}">\n                  <button data-action="export" data-format="csv" data-list-id="${e.listId}" data-list-name="${xe(e.name)}">CSV</button>\n                  <button data-action="export" data-format="json" data-list-id="${e.listId}" data-list-name="${xe(e.name)}">JSON</button>\n                  <button data-action="export" data-format="xlsx" data-list-id="${e.listId}" data-list-name="${xe(e.name)}">Excel</button>\n                </div>\n              </div>\n              <button class="btn-icon btn-danger" title="Delete list" data-action="delete" data-list-id="${e.listId}" data-list-name="${xe(e.name)}">\n                <span class="material-symbols-outlined">delete</span>\n              </button>\n            </div>\n          </div>\n          <div class="list-accordion-content" data-list-id="${e.listId}">\n            <div class="list-accordion-loading">\n              <div class="spinner"></div>\n              <span>Loading items...</span>\n            </div>\n          </div>\n        </div>\n      `;
      })
      .join("");
    ((e.innerHTML = `<div class="list-accordion">${a}</div>`),
      document.querySelectorAll(".list-accordion-header").forEach((e) => {
        e.addEventListener("click", M);
      }),
      document
        .querySelectorAll('[data-action="export-toggle"]')
        .forEach((e) => {
          e.addEventListener("click", function (e) {
            e.stopPropagation();
            const t = this.getAttribute("data-list-id"),
              n = document.querySelector(
                `.accordion-export-menu[data-list-id="${t}"]`,
              );
            (document
              .querySelectorAll(".accordion-export-menu.show")
              .forEach((e) => {
                e !== n && e.classList.remove("show");
              }),
              n.classList.toggle("show"));
          });
        }),
      document
        .querySelectorAll('[data-action="complete-profiles"], [data-action="export-crm"]')
        .forEach((btn) => {
          btn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            const id = btn.dataset.listId;
            const items = await window.ListsAPI.getAllListItems(null, null, id);
            const term = searchTermFromList(h.find((l) => l.listId === id));
            btn.dataset.action === "export-crm" ? exportCrm(items, term) : openProfiles(items, term);
          });
        }),
      document.querySelectorAll('[data-action="export"]').forEach((e) => {
        e.addEventListener("click", function (e) {
          e.stopPropagation();
          const t = this.getAttribute("data-format");
          (!(async function (e, t, n) {
            try {
              let a = $[e];
              if (!a) {
                const t = await S();
                if (!t) throw new Error("Not authenticated");
                ((a = await window.ListsAPI.getAllListItems(t, w, e)),
                  ($[e] = a));
              }
              if (0 === a.length)
                return void k("error", "Export Failed", "This list is empty.");
              const o = ye(a),
                s = t
                  .toLowerCase()
                  .replace(/\s+/g, "_")
                  .replace(/[^a-z0-9_-]/g, "");
              switch (n) {
                case "csv":
                  Te(he(a, o), `${s}.csv`);
                  break;
                case "json":
                  Se(toJson(a), `${s}.json`);
                  break;
                case "xlsx":
                  Ce(a, o, `${s}.xlsx`);
              }
              k(
                "success",
                "Export Complete",
                `List exported as ${n.toUpperCase()}.`,
              );
            } catch (e) {
              (console.error("Error exporting list:", e),
                k(
                  "error",
                  "Export Failed",
                  e.message || "Failed to export list.",
                ));
            }
          })(
            this.getAttribute("data-list-id"),
            this.getAttribute("data-list-name"),
            t,
          ),
            this.closest(".accordion-export-menu").classList.remove("show"));
        });
      }),
      document
        .querySelectorAll('.list-accordion-actions [data-action="delete"]')
        .forEach((e) => {
          e.addEventListener("click", function (e) {
            var t, n;
            (e.stopPropagation(),
              (t = this.getAttribute("data-list-id")),
              (n = this.getAttribute("data-list-name")),
              (E = t),
              (L = n),
              K &&
                ((document.getElementById("deleteListName").textContent = n),
                K.removeAttribute("hidden")));
          });
        }),
      document.addEventListener("click", function () {
        document
          .querySelectorAll(".accordion-export-menu.show")
          .forEach((e) => {
            e.classList.remove("show");
          });
      }));
  }
  async function M(e) {
    const t = e.currentTarget,
      n = t.getAttribute("data-list-id"),
      a = t.closest(".list-accordion-item"),
      o = a.querySelector(".list-accordion-content");
    if (a.classList.contains("expanded")) a.classList.remove("expanded");
    else if ((a.classList.add("expanded"), $[n])) _(o, $[n]);
    else
      try {
        const e = await S();
        if (!e) throw new Error("Not authenticated");
        const t = await window.ListsAPI.getAllListItems(e, w, n);
        (($[n] = t), _(o, t));
      } catch (e) {
        (console.error("Error loading list items:", e),
          (o.innerHTML =
            '\n        <div class="list-accordion-empty">\n          <span class="material-symbols-outlined">error</span>\n          Failed to load items. Please try again.\n        </div>\n      '));
      }
  }
  function _(e, t) {
    if (0 === t.length)
      return void (e.innerHTML =
        '\n        <div class="list-accordion-empty">\n          <span class="material-symbols-outlined">inbox</span>\n          This list is empty.\n        </div>\n      ');
    const n = ye(t),
      a = n.map((e) => `<th>${xe(e)}</th>`).join(""),
      o = t
        .map(
          (e) =>
            `<tr>${n
              .map((t) => {
                const n = ProfileUtils.cellValue(e[t]);
                return ("Google Maps URL" !== t &&
                  "Website" !== t &&
                  "Booking URL" !== t) ||
                  !n
                  ? `<td>${xe(String(n))}</td>`
                  : `<td><a href="${xe(String(n))}" target="_blank" rel="noopener noreferrer">Link</a></td>`;
              })
              .join("")}</tr>`,
        )
        .join("");
    e.innerHTML = `\n      <div class="list-accordion-table-wrapper">\n        <table class="data-table">\n          <thead><tr>${a}</tr></thead>\n          <tbody>${o}</tbody>\n        </table>\n      </div>\n    `;
  }
  function P() {
    document.querySelectorAll(".list-selector").forEach((e) => {
      const t = e.value;
      ((e.innerHTML = '<option value="">Select a list...</option>'),
        h.forEach((t) => {
          const n = document.createElement("option");
          ((n.value = t.listId),
            (n.textContent = `${t.name} (${t.itemCount} items)`),
            e.appendChild(n));
        }),
        t && h.some((e) => e.listId === t) && (e.value = t));
    });
  }
  const D = document.getElementById("settingsToggle"),
    N = document.getElementById("settingsMenu");
  function j() {
    N && (N.classList.remove("show"), D.setAttribute("aria-expanded", "false"));
  }
  D &&
    N &&
    (D.addEventListener("click", function (e) {
      (e.stopPropagation(),
        N.classList.contains("show")
          ? j()
          : (N.classList.add("show"), D.setAttribute("aria-expanded", "true")));
    }),
    document.addEventListener("click", function (e) {
      N.contains(e.target) || D.contains(e.target) || j();
    }),
    document.addEventListener("keydown", function (e) {
      "Escape" === e.key &&
        (j(),
        ["supportModal", "createListModal", "deleteConfirmModal"].forEach(
          (e) => {
            const t = document.getElementById(e);
            t && !t.hasAttribute("hidden") && t.setAttribute("hidden", "");
          },
        ));
    }));
  const H = document.getElementById("createNewListBtn");
  H &&
    H.addEventListener("click", function () {
      Y(!1);
    });
  const q = document.getElementById("supportButton"),
    R = document.getElementById("supportModal"),
    F = document.getElementById("closeSupportModal"),
    U = document.getElementById("closeSupportModalBtn"),
    O = document.getElementById("supportForm"),
    G = document.getElementById("submitSupportBtn");
  function V() {
    if (R) {
      if ((R.setAttribute("hidden", ""), O)) {
        O.reset();
        const e = document.getElementById("supportEmail");
        e && I && (e.value = I);
      }
      const e = document.getElementById("supportFormError"),
        t = document.getElementById("supportFormSuccess");
      (e && (e.textContent = ""), t && (t.textContent = ""));
    }
  }
  (q &&
    q.addEventListener("click", function () {
      if ((j(), R)) {
        R.removeAttribute("hidden");
        const e = document.getElementById("supportEmail");
        e && I && (e.value = I);
      }
    }),
    F && F.addEventListener("click", V),
    U && U.addEventListener("click", V),
    R &&
      R.addEventListener("click", function (e) {
        e.target === R && V();
      }));
  const W = document.getElementById("createListModal"),
    X = document.getElementById("closeCreateListModal"),
    z = document.getElementById("closeCreateListModalBtn"),
    J = document.getElementById("createListForm"),
    Q = document.getElementById("submitCreateListBtn");
  function Y(e = !1) {
    if ((j(), W)) {
      (W.removeAttribute("hidden"),
        (document.getElementById("listName").value = ""),
        (document.getElementById("createListError").textContent = ""));
      const t = document.getElementById("addCurrentResultsRow"),
        n = document.getElementById("addCurrentResults");
      (m.length > 0
        ? ((t.style.display = "flex"), (n.checked = e))
        : ((t.style.display = "none"), (n.checked = !1)),
        document.getElementById("listName").focus());
    }
  }
  function Z() {
    W && W.setAttribute("hidden", "");
  }
  (X && X.addEventListener("click", Z),
    z && z.addEventListener("click", Z),
    W &&
      W.addEventListener("click", function (e) {
        e.target === W && Z();
      }),
    J &&
      J.addEventListener("submit", async function (e) {
        e.preventDefault();
        const t = document.getElementById("createListError"),
          n = Q.querySelector(".btn-text"),
          a = Q.querySelector(".btn-spinner"),
          o = document.getElementById("listName").value.trim(),
          s = document.getElementById("addCurrentResults").checked;
        if (o) {
          ((n.style.display = "none"),
            (a.style.display = "inline-flex"),
            (Q.disabled = !0),
            (t.textContent = ""));
          try {
            const e = await S();
            if (!e) throw new Error("Not authenticated");
            const t = await window.ListsAPI.createList(e, w, o);
            (console.log("Created list:", t),
              h.unshift(t),
              P(),
              Z(),
              s && m.length > 0
                ? await oe(t.listId, t.name)
                : k(
                    "success",
                    "List Created",
                    `"${o}" has been created successfully.`,
                  ),
              await C());
          } catch (e) {
            (console.error("Error creating list:", e),
              (t.textContent =
                e.message || "Failed to create list. Please try again."));
          }
          ((n.style.display = "inline"),
            (a.style.display = "none"),
            (Q.disabled = !1));
        } else t.textContent = "Please enter a list name.";
      }));
  const K = document.getElementById("deleteConfirmModal"),
    ee = document.getElementById("closeDeleteConfirmModal"),
    te = document.getElementById("cancelDeleteBtn"),
    ne = document.getElementById("confirmDeleteBtn");
  function ae() {
    K && (K.setAttribute("hidden", ""), (E = null), (L = null));
  }
  async function oe(e, t) {
    if (m && 0 !== m.length)
      try {
        const n = await S();
        if (!n) throw new Error("Not authenticated");
        k(
          "info",
          "Adding to List",
          `Adding ${m.length} businesses to "${t}"...`,
        );
        const a = await window.ListsAPI.addItemsToList(n, w, e, m),
          o = [];
        (a.added > 0 && o.push(`${a.added} added`),
          a.duplicates > 0 && o.push(`${a.duplicates} duplicates skipped`),
          a.limitExceeded > 0 &&
            o.push(`${a.limitExceeded} exceeded daily limit`));
        const s = o.join(", ");
        delete $[e];
        const i = await window.ListsAPI.getDailyItemLimit(n);
        (a.limitExceeded > 0 && 0 === a.added
          ? k(
              "error",
              "Daily Limit Reached",
              `You've reached your daily limit of ${i.toLocaleString()} leads. Try again tomorrow.`,
            )
          : a.limitExceeded > 0
            ? k(
                "info",
                "Partial Add",
                `${s}. Daily limit: ${i.toLocaleString()} leads.`,
                "View List",
                () => {
                  const t = document.querySelector(
                    `.list-accordion-item[data-list-id="${e}"]`,
                  );
                  t &&
                    !t.classList.contains("expanded") &&
                    t.querySelector(".list-accordion-header").click();
                },
              )
            : k("success", "Added to List", `${s}`, "View List", () => {
                const t = document.querySelector(
                  `.list-accordion-item[data-list-id="${e}"]`,
                );
                t &&
                  !t.classList.contains("expanded") &&
                  t.querySelector(".list-accordion-header").click();
              }),
          await C(),
          A(),
          (f = e));
      } catch (e) {
        (console.error("Error adding to list:", e),
          k(
            "error",
            "Failed to Add",
            e.message || "Failed to add businesses to list.",
          ));
      }
    else k("error", "No Data", "No businesses to add to the list.");
  }
  function se() {
    const e = document.querySelector(".list-selector");
    if (!e) return;
    const t = e.value;
    if (!t)
      return void k(
        "error",
        "No List Selected",
        "Please select a list or create a new one.",
      );
    const n = h.find((e) => e.listId === t);
    n && oe(t, n.name);
  }
  (ee && ee.addEventListener("click", ae),
    te && te.addEventListener("click", ae),
    K &&
      K.addEventListener("click", function (e) {
        e.target === K && ae();
      }),
    ne &&
      ne.addEventListener("click", async function () {
        if (!E) return;
        const e = ne.querySelector(".btn-text"),
          t = ne.querySelector(".btn-spinner");
        ((e.style.display = "none"),
          (t.style.display = "inline-flex"),
          (ne.disabled = !0));
        try {
          const e = await S();
          if (!e) throw new Error("Not authenticated");
          (await window.ListsAPI.deleteList(e, w, E),
            delete $[E],
            (h = h.filter((e) => e.listId !== E)),
            P(),
            k("success", "List Deleted", `"${L}" has been deleted.`),
            ae(),
            B());
        } catch (e) {
          (console.error("Error deleting list:", e),
            k(
              "error",
              "Delete Failed",
              e.message || "Failed to delete list. Please try again.",
            ));
        }
        ((e.style.display = "inline"),
          (t.style.display = "none"),
          (ne.disabled = !1));
      }));
  const ie = localStorage.getItem("theme") || "light";
  function re(e) {
    const t = s.querySelector(".material-symbols-outlined"),
      n = s.querySelector("span:last-child");
    "dark" === e
      ? ((t.textContent = "light_mode"),
        (n.textContent = "Light Mode"),
        s.setAttribute("aria-label", "Toggle light mode"))
      : ((t.textContent = "dark_mode"),
        (n.textContent = "Dark Mode"),
        s.setAttribute("aria-label", "Toggle dark mode"));
  }
  function le(e) {
    return (
      e && (e.match(/google\.[a-z.]+\/maps/i) || e.match(/maps\.google\.[a-z.]+/i))
    );
  }
  function de(e = 3, t = 300) {
    return new Promise((n) => {
      !(async function a(o) {
        chrome.tabs.query({ windowType: "normal" }, function (s) {
          console.log(
            `Fallback search attempt ${o}/${e}, found ${s.length} tabs`,
          );
          const i = s.find((e) => e.url && le(e.url));
          if (i)
            return (
              console.log("Found Google Maps tab as fallback:", i.id, i.url),
              void n(i)
            );
          const r = s.find(
            (e) => e.active && e.url && !e.url.includes("chrome-extension://"),
          );
          if (r)
            return (
              console.log("Found active non-extension tab as fallback:", r.id),
              void n(r)
            );
          const l = s.find(
            (e) => e.url && !e.url.includes("chrome-extension://"),
          );
          if (l)
            return (
              console.log("Found non-extension tab as fallback:", l.id),
              void n(l)
            );
          o < e
            ? (console.log(`No suitable tab found, retrying in ${t}ms...`),
              setTimeout(() => a(o + 1), t))
            : (console.log("No suitable tab found after all retries"), n(null));
        });
      })(1);
    });
  }
  function ce(e) {
    const t = document.getElementById("siteStatus"),
      n = document.getElementById("siteStatusText"),
      a = t.querySelector(".material-symbols-outlined");
    le(e)
      ? (t.classList.remove("warning"),
        t.classList.add("ready"),
        (a.textContent = "check_circle"),
        (n.textContent = "Google Maps"),
        t.setAttribute("title", "Connected to Google Maps - Ready to extract"))
      : (t.classList.remove("ready"),
        t.classList.add("warning"),
        (a.textContent = "warning"),
        (n.textContent = "Not on Google Maps"),
        t.setAttribute(
          "title",
          "Warning: This tool works best on Google Maps",
        ));
  }
  async function ue() {
    await new Promise((e) => setTimeout(e, 200));
    const e = await de();
    e
      ? ((i = e.id),
        console.log("Using fallback tab:", i, e.url),
        ce(e.url),
        me(e.url))
      : (console.error("No suitable tab found"),
        ge(
          "Could not connect to a tab. Please close this window, go to Google Maps, and click the extension icon again.",
        ),
        ce(null));
  }
  function me(e) {
    const t = le(e);
    n.innerHTML = t
      ? '\n        <div class="empty-state">\n          <span class="material-symbols-outlined empty-state-icon" aria-hidden="true" style="color: var(--color-success);">check_circle</span>\n          <h3>Ready to Extract Data</h3>\n          <p>Connected to Google Maps. Configure your extraction options above and click "Extract Business Data" to begin scraping.</p>\n        </div>\n      '
      : '\n        <div class="empty-state">\n          <span class="material-symbols-outlined empty-state-icon" aria-hidden="true" style="color: var(--color-secondary);">warning</span>\n          <h3>Warning: Not on Google Maps</h3>\n          <p>This tool is optimized for Google Maps. For best results, navigate to a Google Maps search page before extracting data.</p>\n          <p style="margin-top: var(--spacing-md); font-size: var(--font-size-sm); opacity: 0.8;">You can still try to extract data from the current page, but results may vary.</p>\n        </div>\n      ';
  }
  (document.documentElement.setAttribute("data-theme", ie),
    re(ie),
    s.addEventListener("click", function (e) {
      e.stopPropagation();
      const t =
        "dark" === document.documentElement.getAttribute("data-theme")
          ? "light"
          : "dark";
      (document.documentElement.setAttribute("data-theme", t),
        localStorage.setItem("theme", t),
        re(t),
        j());
      const n = document.createElement("div");
      (n.setAttribute("role", "status"),
        n.setAttribute("aria-live", "polite"),
        (n.className = "sr-only"),
        (n.textContent = ("dark" === t ? "Dark" : "Light") + " mode enabled"),
        document.body.appendChild(n),
        setTimeout(() => n.remove(), 1e3));
    }),
    setTimeout(() => {
      !(async function () {
        const e = await (async () => {
          const win = await chrome.windows.getCurrent();
          const key = `window_${win.id}_originalTab`;
          const stored = (await chrome.storage.session.get(key))[key];
          if (stored) return stored;
          const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
          return tab ? tab.id : null;
        })();
        e
          ? chrome.tabs.get(e, async function (t) {
              if (chrome.runtime.lastError)
                (console.error(
                  "Original tab no longer exists:",
                  chrome.runtime.lastError,
                ),
                  await ue());
              else if (t.url && le(t.url))
                ((i = e),
                  console.log(
                    "Connected to original Google Maps tab:",
                    i,
                    t.url,
                  ),
                  ce(t.url),
                  me(t.url));
              else {
                console.log(
                  "Stored tab is not Google Maps, searching for Google Maps tab...",
                );
                const n = await de();
                n && le(n.url)
                  ? ((i = n.id),
                    console.log("Found Google Maps tab:", i, n.url),
                    ce(n.url),
                    me(n.url))
                  : ((i = e),
                    console.log(
                      "No Google Maps tab found, using stored tab:",
                      i,
                      t.url,
                    ),
                    ce(t.url),
                    me(t.url));
              }
            })
          : (console.log("No stored tab ID, trying fallback..."), await ue());
      })();
    }, 100),
    chrome.tabs.onActivated.addListener(function (e) {
      chrome.tabs.get(e.tabId, function (t) {
        chrome.runtime.lastError ||
          (t.url &&
            !t.url.includes("chrome-extension://") &&
            (ce(t.url),
            le(t.url) &&
              !r &&
              ((i = e.tabId), console.log("Switched to Google Maps tab:", i)),
            0 !== m.length || r || me(t.url)));
      });
    }),
    chrome.tabs.onUpdated.addListener(function (e, t) {
      t.url &&
        !t.url.includes("chrome-extension://") &&
        chrome.tabs.query({ active: !0, currentWindow: !1 }, function (n) {
          n.find((t) => t.id === e) &&
            (ce(t.url), le(t.url) && !r && (i = e), 0 !== m.length || r || me(t.url));
        });
    }),
    chrome.runtime.onMessage.addListener(function (e, t, n) {
      if ("preloadProgress" === e.action) {
        const t = document.getElementById("preloadBusinessCount");
        t && (t.textContent = `${e.businessCount} businesses found so far`);
      }
    }),
    e.addEventListener("click", function () {
      if (i)
        return r
          ? (console.log("Stop button clicked - stopping extraction"),
            void (pe && (pe(), (pe = null))))
          : void chrome.tabs.get(i, function (o) {
              if (chrome.runtime.lastError)
                return (
                  console.error(
                    "Tab validation failed:",
                    chrome.runtime.lastError,
                  ),
                  void ge(
                    "Original tab is no longer available. Please close this window and try again.",
                  )
                );
              ((r = !0), (t.style.display = "none"));
              runStartedAt = Date.now();
              runInfo = "";
              runDetails = "";
              runLabel = "";
              startTicker();
              if (gridSpec()) return void runGrid(gridSpec());
              const s = a.checked;
              (console.log("Scrape all pages:", s),
                s
                  ? (e.classList.remove("btn-primary"),
                    e.classList.add("btn-danger"),
                    (e.innerHTML =
                      '\n      <span class="material-symbols-outlined" aria-hidden="true">stop_circle</span>\n      <span>Stop Extracting Data</span>\n    '),
                    e.setAttribute("aria-label", "Stop extraction"),
                    (function () {
                      r = !0;
                      let e = !1;
                      ((pe = () => {
                        (console.log(
                          "Stop requested by user - sending stopPreload to content script",
                        ),
                          (e = !0),
                          chrome.tabs.sendMessage(
                            i,
                            { action: "stopPreload" },
                            () => {
                              chrome.runtime.lastError &&
                                console.log(
                                  "stopPreload message error (may be expected):",
                                  chrome.runtime.lastError.message,
                                );
                            },
                          ));
                      }),
                        (n.innerHTML =
                          '\n      <div class="progress-card fade-in" role="status" aria-live="polite">\n        <div class="progress-header">\n          <div class="spinner" aria-hidden="true"></div>\n          <h4>Loading all results...</h4>\n        </div>\n        <div class="progress-info">\n          <span>Scrolling to load all businesses. This may take a moment...</span>\n        </div>\n        <div class="progress-info" style="margin-top: 8px;">\n          <span id="preloadBusinessCount">0 businesses found so far</span>\n        </div>\n      </div>\n    '),
                        new Promise((e) => {
                          i
                            ? chrome.tabs.update(i, { active: !0 }, () => {
                                setTimeout(e, 100);
                              })
                            : e();
                        }).then(() => {
                          (console.log("Phase 1: Starting preload..."),
                            console.log(
                              "Sending preloadContent message to tab:",
                              i,
                            ),
                            chrome.tabs.sendMessage(
                              i,
                              { action: "preloadContent" },
                              function (t) {
                                if (chrome.runtime.lastError)
                                  return (
                                    console.error(
                                      "Preload error:",
                                      chrome.runtime.lastError.message,
                                    ),
                                    ge(
                                      `Error: Could not connect to page (${chrome.runtime.lastError.message}). Please refresh the Google Maps tab and try again.`,
                                    ),
                                    d(),
                                    void (r = !1)
                                  );
                                if (
                                  (console.log("Preload result:", t),
                                  !t || !t.success)
                                )
                                  return (
                                    ge(
                                      "Could not scroll the results panel. Make sure you are on a Google Maps search results page.",
                                    ),
                                    d(),
                                    void (r = !1)
                                  );
                                const a = t.stoppedByUser || e;
                                (a &&
                                  console.log(
                                    "Preload was stopped by user - proceeding to extract loaded data",
                                  ),
                                  (function (e) {
                                    n.innerHTML = `\n      <div class="progress-card fade-in" role="status" aria-live="polite">\n        <div class="progress-header">\n          <div class="spinner" aria-hidden="true"></div>\n          <h4>Extracting data...</h4>\n        </div>\n        <div class="progress-info">\n          <span>Extracting data from ${e} businesses...</span>\n        </div>\n      </div>\n    `;
                                  })(t.businessCount),
                                  console.log(
                                    "Phase 2: Extracting all businesses...",
                                  ),
                                  chrome.tabs.sendMessage(
                                    i,
                                    { action: "getCompanies", enrich: document.getElementById("enrichDetails").checked },
                                    function (e) {
                                      if (
                                        ((r = !1),
                                        d(),
                                        chrome.runtime.lastError)
                                      )
                                        return (
                                          console.error(
                                            "Extraction error:",
                                            chrome.runtime.lastError,
                                          ),
                                          void ge(
                                            "Error extracting data. Please try again.",
                                          )
                                        );
                                      e && e.companies && e.companies.length > 0
                                        ? (e.searchQuery && (g = e.searchQuery),
                                          console.log(
                                            `Extracted ${e.companies.length} companies${a ? " (stopped early)" : ""}`,
                                          ),
                                          be(e.companies, a))
                                        : ge(
                                            "No companies found. Try scrolling manually first to ensure businesses are visible.",
                                          );
                                    },
                                  ));
                              },
                            ));
                        }));
                    })())
                  : ((e.disabled = !0),
                    (n.innerHTML =
                      '\n      <div class="progress-card fade-in" role="status" aria-live="polite">\n        <div class="progress-header">\n          <div class="spinner" aria-hidden="true"></div>\n          <h4>Extracting data from current page...</h4>\n        </div>\n        <div class="progress-info">\n          <span>Processing...</span>\n        </div>\n      </div>\n    '),
                    chrome.tabs.sendMessage(
                      i,
                      { action: "getCompanies", enrich: document.getElementById("enrichDetails").checked },
                      function (t) {
                        if (
                          ((r = !1),
                          (e.disabled = !1),
                          chrome.runtime.lastError)
                        )
                          return (
                            console.error(
                              "Chrome runtime error:",
                              chrome.runtime.lastError,
                            ),
                            void ge(
                              "Error: Could not connect to page. Please refresh the original tab and try again.",
                            )
                          );
                        t && t.companies && t.companies.length > 0
                          ? (t.searchQuery && (g = t.searchQuery),
                            be(t.companies))
                          : ge("No companies found on this page.");
                      },
                    )));
            });
      ge("No active tab connected. Please close this window and try again.");
    }),
    t.addEventListener("click", function () {
      (chrome.storage.local.remove("lastResults"),
        (m = []),
        (n.innerHTML =
        '\n      <div class="empty-state">\n        <span class="material-symbols-outlined empty-state-icon" aria-hidden="true">travel_explore</span>\n        <h3>Ready to Extract Data</h3>\n        <p>Configure your extraction options above and click "Extract Business Data" to begin scraping the active tab.</p>\n      </div>\n    '),
        (t.style.display = "none"));
    }));
  let pe = null,
    runStartedAt = null,
    runInfo = "",
    runDetails = "",
    runLabel = "",
    tickTimer = null;
  function fmtDur(ms) {
    const sec = Math.round(ms / 1000);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h ? `${h}h ${m}min ${s}s` : m ? `${m}min ${s}s` : `${s}s`;
  }
  function startTicker() {
    clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      const el = document.getElementById("elapsedTime");
      el && runStartedAt && (el.textContent = fmtDur(Date.now() - runStartedAt));
    }, 1000);
  }
  setTimeout(async () => {
    if (m.length || r) return;
    const { lastResults } = await chrome.storage.local.get("lastResults");
    if (!lastResults || !lastResults.items || !lastResults.items.length) return;
    if (m.length || r) return;
    g = lastResults.query || g;
    runInfo = lastResults.runInfo || "";
    be(lastResults.items);
    k(
      "info",
      "Resultados restaurados",
      `${lastResults.items.length} empresas da última extração (${new Date(lastResults.savedAt).toLocaleString()}).`,
    );
  }, 1500);
  async function autoSave(items) {
    try {
      const label = runLabel || g;
      const name = `${label} · ${new Date().toLocaleString("pt-BR")}`;
      const list = await window.ListsAPI.createList(null, null, name, { runInfo });
      const res = await window.ListsAPI.addItemsToList(null, null, list.listId, items);
      await C();
      k("success", "Salvo no histórico", `${res.added} empresas salvas automaticamente neste navegador.`);
    } catch (err) {
      console.error("Auto-save failed:", err);
      k("error", "Falha ao salvar", err.message || "Não foi possível salvar no histórico.");
    }
  }
  const GRID_PRESETS = {
    tiny: { radius: 0, step: 3, zoom: 13 },
    small: { radius: 3, step: 3, zoom: 14 },
    medium: { radius: 5, step: 3, zoom: 14 },
    large: { radius: 8, step: 3, zoom: 14 },
    metro: { radius: 12, step: 3, zoom: 14 },
  };
  const gridEl = (id) => document.getElementById(id);
  function countGridPoints(radius, step) {
    if (radius <= 0) return 1;
    const n = Math.floor(radius / step);
    let c = 0;
    for (let y = -n; y <= n; y++)
      for (let x = -n; x <= n; x++) Math.hypot(x * step, y * step) <= radius + 1e-9 && c++;
    return c;
  }
  function updateGridHint() {
    const hint = gridEl("gridHint");
    if (!hint) return;
    const count = (id) => gridEl(id).value.split("\n").map((s) => s.trim()).filter(Boolean).length;
    const radius = parseFloat(gridEl("gridRadius").value) || 0;
    const step = Math.max(0.5, parseFloat(gridEl("gridStep").value) || 3);
    const zoom = parseInt(gridEl("gridZoom").value, 10) || 14;
    const points = countGridPoints(radius, step);
    const searches = points * Math.max(count("gridTerms"), 1) * Math.max(count("gridLocations"), 1);
    const perSearch = gridEl("fastMode").checked ? 16000 : 48000;
    const mpp = (156543 * 0.92) / Math.pow(2, zoom);
    const viewKm = ((1024 * mpp) / 1000).toFixed(0);
    const viewKmH = ((768 * mpp) / 1000).toFixed(0);
    const maxStep = 0.7 * ((768 * mpp) / 1000);
    const lines = [{ t: `≈ ${points} ponto(s) · ${searches} busca(s) · ~${fmtDur(searches * perSearch)} (estimado) · área visível ~${viewKm}×${viewKmH} km`, w: false }];
    radius > 0 && step > maxStep && lines.push({ t: `Espaçamento de ${step} km é maior que ~${maxStep.toFixed(1)} km (70% da área visível no zoom ${zoom}): pode deixar buracos entre os pontos.`, w: true });
    radius > 0 && step > radius && lines.push({ t: "Espaçamento maior que o raio: só o ponto central será pesquisado.", w: true });
    searches > 40 && lines.push({ t: `${searches} buscas é bastante: considere reduzir raio, termos ou usar zonas/bairros.`, w: true });
    zoom < 12 && lines.push({ t: "Zoom abaixo de 12 enxerga uma área enorme, mas cada busca devolve no máximo ~120 resultados: vai perder empresas.", w: true });
    zoom > 15 && step > 1.5 && lines.push({ t: "Zoom acima de 15 enxerga pouca área; use espaçamento menor (≤ 1,5 km) ou reduza o zoom.", w: true });
    hint.innerHTML = lines.map((l) => `<div${l.w ? ' class="warn"' : ""}>${l.w ? "⚠ " : ""}${xe(l.t)}</div>`).join("");
  }
  function applyGridPreset(key) {
    const p = GRID_PRESETS[key];
    if (!p) return;
    gridEl("gridRadius").value = p.radius;
    gridEl("gridStep").value = p.step;
    gridEl("gridZoom").value = p.zoom;
    gridEl("gridPreset").value = key;
    updateGridHint();
  }
  gridEl("gridPreset").addEventListener("change", (ev) => applyGridPreset(ev.target.value));
  gridEl("gridPopulation").addEventListener("input", (ev) => {
    const pop = parseInt(ev.target.value, 10);
    if (!pop) return;
    applyGridPreset(pop < 30000 ? "tiny" : pop < 100000 ? "small" : pop < 300000 ? "medium" : pop < 1000000 ? "large" : "metro");
  });
  ["gridRadius", "gridStep", "gridZoom"].forEach((id) =>
    gridEl(id).addEventListener("input", () => {
      gridEl("gridPreset").value = "custom";
      updateGridHint();
    }),
  );
  ["gridTerms", "gridLocations"].forEach((id) => gridEl(id).addEventListener("input", updateGridHint));
  gridEl("fastMode").addEventListener("change", updateGridHint);
  updateGridHint();
  function gridSpec() {
    const lines = (id) =>
      document
        .getElementById(id)
        .value.split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    const terms = lines("gridTerms");
    if (!terms.length) return null;
    const locs = lines("gridLocations");
    return { terms, locs: locs.length ? locs : [""] };
  }
  function parseCoords(loc) {
    const m = loc.match(
      /^\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*$/,
    );
    return m ? { lat: parseFloat(m[1]), lng: parseFloat(m[2]) } : null;
  }
  function gridPoints(center, radiusKm, stepKm) {
    const kmLat = 111.32;
    const kmLng = 111.32 * Math.cos((center.lat * Math.PI) / 180);
    const n = Math.floor(radiusKm / stepKm);
    const pts = [];
    for (let dy = -n; dy <= n; dy++) {
      for (let dx = -n; dx <= n; dx++) {
        const x = dx * stepKm;
        const y = dy * stepKm;
        const dist = Math.hypot(x, y);
        dist <= radiusKm + 1e-9 &&
          pts.push({ lat: center.lat + y / kmLat, lng: center.lng + x / kmLng, dist });
      }
    }
    return pts.sort((p, q) => p.dist - q.dist);
  }
  function gridUrl(term, place, zoom) {
    return place.lat != null
      ? `https://www.google.com/maps/search/${encodeURIComponent(term)}/@${place.lat.toFixed(6)},${place.lng.toFixed(6)},${zoom}z`
      : `https://www.google.com/maps/search/${encodeURIComponent((term + " " + place.text).trim())}`;
  }
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const sendTab = (msg) =>
    new Promise((res) =>
      chrome.tabs.sendMessage(i, msg, (resp) =>
        res(chrome.runtime.lastError ? null : resp),
      ),
    );
  const gotoAndWait = (url) =>
    new Promise((res) => {
      const done = () => {
        chrome.tabs.onUpdated.removeListener(onUpdated);
        res();
      };
      const onUpdated = (id, info) => {
        id === i && info.status === "complete" && done();
      };
      chrome.tabs.onUpdated.addListener(onUpdated);
      chrome.tabs.update(i, { url, active: true }, () => setTimeout(done, 30000));
    });
  const onCaptcha = async () => {
    const tab = await new Promise((res) => chrome.tabs.get(i, res));
    return !!(tab && tab.url && /google\.[a-z.]+\/sorry\//i.test(tab.url));
  };
  async function runGrid({ terms, locs }) {
    const zoom = parseInt(document.getElementById("gridZoom").value, 10) || 14;
    const radius = parseFloat(document.getElementById("gridRadius").value) || 0;
    const step = Math.max(0.5, parseFloat(document.getElementById("gridStep").value) || 3);
    const enrich = document.getElementById("enrichDetails").checked;
    const fast = document.getElementById("fastMode").checked;
    runLabel = terms.join(", ") + (locs.some(Boolean) ? " — " + locs.filter(Boolean).join("; ") : "");
    const unique = new Map();
    let stopped = false;
    const resolveCenter = async (loc) => {
      await gotoAndWait(
        `https://www.google.com/maps/search/${encodeURIComponent(loc)}`,
      );
      for (let t = 0; t < 20; t++) {
        const tab = await new Promise((res) => chrome.tabs.get(i, res));
        const m = tab && tab.url && tab.url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
        if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };
        await sleep(700);
      }
      return null;
    };

    e.classList.remove("btn-primary");
    e.classList.add("btn-danger");
    e.innerHTML =
      '<span class="material-symbols-outlined" aria-hidden="true">stop_circle</span><span>Stop Extracting Data</span>';
    e.setAttribute("aria-label", "Stop extraction");
    pe = () => {
      stopped = true;
      sendTab({ action: "stopPreload" });
    };
    const status = (title, line) => {
      n.innerHTML = `
      <div class="progress-card fade-in" role="status" aria-live="polite">
        <div class="progress-header"><div class="spinner" aria-hidden="true"></div><h4>${xe(title)}</h4></div>
        <div class="progress-info"><span>${xe(line)}</span></div>
        <div class="progress-info"><span>⏱ Tempo decorrido: <strong id="elapsedTime">${fmtDur(Date.now() - runStartedAt)}</strong></span></div>
      </div>`;
    };

    const places = [];
    for (let k = 0; k < locs.length && !stopped; k++) {
      const loc = locs[k];
      const center = !loc ? null : parseCoords(loc) || (radius > 0 ? (status("Resolvendo locais...", loc), await resolveCenter(loc)) : null);
      if (radius > 0 && center) {
        gridPoints(center, radius, step).forEach((pt, idx) =>
          places.push({
            lat: pt.lat,
            lng: pt.lng,
            label: `${loc || "ponto"} · ponto ${idx + 1} (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})`,
          }),
        );
      } else if (center) {
        places.push({ lat: center.lat, lng: center.lng, label: loc });
      } else {
        places.push({ text: loc, label: loc });
      }
    }
    const combos = [];
    terms.forEach((term) => places.forEach((place) => combos.push({ term, place })));
    if (!stopped && combos.length > 30 && !confirm(`Essa busca fará ${combos.length} pesquisas no Maps (${terms.length} termos × ${places.length} pontos) e pode demorar bastante. Continuar?`)) {
      stopped = true;
      unique.clear();
    }
    const elapsed = () => `<div class="progress-info"><span>⏱ Tempo decorrido: <strong id="elapsedTime">${fmtDur(Date.now() - runStartedAt)}</strong></span></div>`;
    const progress = (idx, combo, line) => {
      n.innerHTML = `
      <div class="progress-card fade-in" role="status" aria-live="polite">
        <div class="progress-header"><div class="spinner" aria-hidden="true"></div><h4>Busca em grade: ${idx + 1} de ${combos.length}</h4></div>
        <div class="progress-info"><span>${xe(combo.term)}${combo.place.label ? " — " + xe(combo.place.label) : ""}</span></div>
        <div class="progress-info" style="margin-top: 8px;"><span>${xe(line)} · ${unique.size} empresas únicas até agora</span></div>
        ${elapsed()}
      </div>`;
    };
    let delaySec = 0;
    let tNav = 0, tScroll = 0, tExtract = 0, tPause = 0, tCaptcha = 0, done = 0, fastFallbacks = 0;
    const waitCaptcha = async (idx, combo) => {
      const t0 = Date.now();
      while (!stopped && (await onCaptcha())) {
        progress(idx, combo, "⚠ CAPTCHA detectado — resolva na aba do Maps, a busca retoma sozinha");
        await sleep(2000);
        Date.now() - t0 > 20 * 60 * 1000 && (stopped = true);
      }
      tCaptcha += Date.now() - t0;
    };

    for (let idx = 0; idx < combos.length && !stopped; idx++) {
      const combo = combos[idx];
      if (idx > 0 && delaySec > 0) {
        let ms = delaySec * 1000 * (0.6 + Math.random() * 0.8);
        idx % 8 === 0 && (ms += 20000 + Math.random() * 20000);
        progress(idx, combo, `Pausa de ${Math.round(ms / 1000)}s para evitar bloqueio...`);
        const t0 = Date.now();
        await sleep(ms);
        tPause += Date.now() - t0;
        if (stopped) break;
      }
      progress(idx, combo, "Abrindo busca...");
      let t0 = Date.now();
      await gotoAndWait(gridUrl(combo.term, combo.place, zoom));
      let hasFeed = false;
      let blocked = await onCaptcha();
      for (let t = 0; t < 35 && !stopped && !hasFeed && !blocked; t++) {
        const ping = await sendTab({ action: "ping" });
        hasFeed = !!(ping && ping.hasFeed);
        hasFeed || ((blocked = await onCaptcha()), blocked || (await sleep(700)));
      }
      if (blocked) {
        tNav += Date.now() - t0;
        await waitCaptcha(idx, combo);
        delaySec = Math.max(delaySec, 5);
        idx--;
        continue;
      }
      if (!hasFeed) {
        tNav += Date.now() - t0;
        continue;
      }
      await sleep(1500);
      tNav += Date.now() - t0;
      let resp = null;
      if (fast) {
        progress(idx, combo, "Modo rápido: lendo resultados...");
        t0 = Date.now();
        resp = await sendTab({ action: "fastCompanies" });
        tExtract += Date.now() - t0;
        (resp && resp.companies && resp.companies.length) || (resp = null);
        resp || (fastFallbacks++);
      }
      if (!resp) {
        progress(idx, combo, "Carregando todos os resultados...");
        t0 = Date.now();
        await sendTab({ action: "preloadContent" });
        tScroll += Date.now() - t0;
        progress(idx, combo, enrich ? "Extraindo e enriquecendo..." : "Extraindo...");
        t0 = Date.now();
        resp = await sendTab({ action: "getCompanies", enrich });
        tExtract += Date.now() - t0;
      }
      done++;
      ((resp && resp.companies) || []).forEach((c) => {
        const key =
          c["Place ID"] ||
          c["Google Maps URL"] ||
          `${c["Business Name"]}|${c.Address || ""}`;
        unique.has(key) ||
          unique.set(key, {
            ...c,
            "Search Term": combo.term,
            "Search Location": combo.place.label,
          });
      });
    }

    pe = null;
    r = !1;
    d();
    g = terms[0];
    const total = Date.now() - runStartedAt;
    runDetails = `${done} de ${combos.length} buscas${done ? ` · média ${fmtDur((total - tCaptcha) / done)} por busca` : ""} (navegação ${fmtDur(tNav)}, scroll ${fmtDur(tScroll)}, extração ${fmtDur(tExtract)}, pausas ${fmtDur(tPause)}${tCaptcha ? `, captcha ${fmtDur(tCaptcha)}` : ""})${fast ? ` · modo rápido${fastFallbacks ? `, ${fastFallbacks} busca(s) caíram no scroll` : ""}` : ""}`;
    const all = Array.from(unique.values());
    all.length ? be(all, stopped) : ge(stopped ? "Busca cancelada." : "No companies found.");
  }
  // ---------- Completar perfis e exportar para o CRM ----------
  const PU = ProfileUtils;
  const profilePanel = document.getElementById("profilePanel");
  const storedKey = (key) => `profile_${key}`;
  // Só listas automáticas ("termo · data") têm o termo no nome.
  const searchTermFromList = (list) => ((list && list.name.match(/^(.+) · \d{2}\/\d{2}\/\d{4}/)) || [])[1] || "";
  const withTerm = (items, term) =>
    items.map((it) => (it["Search Term"] || !term || term === "business-data" ? it : { ...it, "Search Term": term }));

  function showProfilePanel(html, actions) {
    profilePanel.innerHTML = `${html}<div class="profile-actions"></div>`;
    const bar = profilePanel.querySelector(".profile-actions");
    actions.forEach(([label, style, onClick]) => {
      const btn = document.createElement("button");
      btn.className = `btn btn-small ${style}`;
      btn.textContent = label;
      btn.addEventListener("click", () => onClick(btn));
      bar.appendChild(btn);
    });
    profilePanel.hidden = false;
  }
  const closeProfilePanel = () => (profilePanel.hidden = true);

  async function loadProfiles(items) {
    const keys = items.map((it) => storedKey(PU.companyIds(it).key));
    const data = await chrome.storage.local.get(keys);
    return keys.map((key) => data[key]);
  }

  async function exportCrm(items, term) {
    if (r) return k("info", "Aguarde", "Há uma extração ou coleta em andamento.");
    if (!items.length) return k("error", "Nada para exportar", "Esta lista está vazia.");
    try {
      const list = withTerm(items, term);
      const profiles = await loadProfiles(list);
      const { rows, skipped } = PU.crmRows(list);
      const day = PU.isoDate(Date.now());
      Te(PU.toCsv(PU.CRM_COLUMNS, rows), `crm-contatos-${day}.csv`);
      Ce(list.map((it, idx) => PU.analysisRow(it, profiles[idx])), PU.ANALYSIS_COLUMNS, `analise-gmn-${day}.xlsx`);
      const reasons = [
        [skipped.semTelefone, "sem telefone"],
        [skipped.telefoneInvalido, "com telefone inválido"],
        [skipped.telefoneFixo, "só com telefone fixo"],
        [skipped.telefoneRepetido, "com telefone repetido"],
      ].filter(([count]) => count);
      const out = reasons.reduce((sum, [count]) => sum + count, 0);
      const pending = profiles.filter((x) => !x).length;
      showProfilePanel(
        `<h4>Exportação para o CRM</h4>
        <p>Contatos no arquivo do CRM: <strong>${rows.length}</strong>. Empresas no arquivo da análise: <strong>${list.length}</strong>.</p>
        <p>${out ? `Fora do arquivo do CRM: <strong>${out}</strong> (${reasons.map((x) => x.join(" ")).join(", ")}).` : "Nenhuma empresa ficou de fora."}</p>
        ${pending ? `<p>Ainda não completadas: ${pending}. Os campos do perfil delas saem como "${PU.NAO_CARREGOU}".</p>` : ""}`,
        [["Fechar", "btn-secondary", closeProfilePanel]],
      );
    } catch (err) {
      console.error("CRM export failed:", err);
      k("error", "Falha ao exportar", err.message || "Não foi possível gerar os arquivos.");
    }
  }

  async function openProfiles(items, term) {
    if (r) return k("info", "Aguarde", "Há uma extração ou coleta em andamento.");
    const profiles = await loadProfiles(items);
    const seen = new Set();
    const options = items
      .map((it, idx) => ({ it, ids: PU.companyIds(it), saved: profiles[idx] }))
      .filter(({ ids }) => (ids.chij || ids.hex) && !seen.has(ids.key) && seen.add(ids.key));
    const noId = items.filter((it) => !PU.companyIds(it).chij && !PU.companyIds(it).hex).length;
    const row = ({ it, saved }, idx) => {
      const info = [
        it.Rating && `nota ${it.Rating}`,
        it["Review Count"] !== undefined && `${String(it["Review Count"]).replace(/[()]/g, "")} avaliações`,
        saved && `${saved.complete ? "completo" : "incompleto"} em ${saved.collectedAt}`,
      ].filter(Boolean);
      return `<li><label><input type="checkbox" data-idx="${idx}"> ${xe(it["Business Name"] || "Sem nome")}${info.length ? ` <small>(${xe(info.join(" · "))})</small>` : ""}</label></li>`;
    };
    showProfilePanel(
      `<h4>Completar perfis</h4>
      <p>Escolha as empresas. Cada perfil abre na aba do Maps, que precisa ficar visível.</p>
      ${noId ? `<p>${noId} sem link do Maps não podem ser completadas.</p>` : ""}
      <label><input type="checkbox" id="profilesAll"> Selecionar todas (menos as já completas)</label>
      <ul class="profile-list">${options.map(row).join("")}</ul>`,
      [
        ["Completar 0 perfis", "btn-primary", () => start()],
        ["Fechar", "btn-secondary", closeProfilePanel],
      ],
    );
    const boxes = [...profilePanel.querySelectorAll("[data-idx]")];
    const go = profilePanel.querySelector(".profile-actions button");
    const refresh = () => {
      const count = boxes.filter((b) => b.checked).length;
      go.textContent = `Completar ${count} ${count === 1 ? "perfil" : "perfis"}`;
      go.disabled = !count;
    };
    document.getElementById("profilesAll").addEventListener("change", (ev) => {
      boxes.forEach((b, idx) => (b.checked = ev.target.checked && !(options[idx].saved && options[idx].saved.complete)));
      refresh();
    });
    boxes.forEach((b) => b.addEventListener("change", refresh));
    refresh();
    const start = () =>
      runProfiles({
        label: term || "",
        items: options
          .filter((_, idx) => boxes[idx].checked)
          .map(({ it, ids }) => ({ ids, name: it["Business Name"] || "Sem nome", url: it["Google Maps URL"], status: "pendente" })),
      });
  }

  const profileUrl = ({ ids, url }) => {
    if (ids.chij) return `https://www.google.com/maps/place/?q=place_id:${ids.chij}&hl=pt-BR`;
    if (/^https:\/\/(www\.google\.com\/maps|maps\.google\.com)\//.test(url || "")) return url;
    return `https://www.google.com/maps/place/data=!4m2!3m1!1s${ids.hex}?hl=pt-BR`;
  };

  async function ensureMapsTab() {
    const tab = i && (await new Promise((res) => chrome.tabs.get(i, (x) => res(chrome.runtime.lastError ? null : x))));
    if (tab && (le(tab.url) || /google\.[a-z.]+\/sorry\//i.test(tab.url || ""))) return;
    i = (await chrome.tabs.create({ url: "https://www.google.com/maps?hl=pt-BR", active: true })).id;
  }

  async function runProfiles(job) {
    if (r) return k("info", "Aguarde", "Há uma extração ou coleta em andamento.");
    r = !0;
    e.disabled = !0;
    let stopped = false;
    let warning = "";
    let failures = 0;
    let common = [];
    const total = job.items.length;
    const save = (extra = {}) => chrome.storage.local.set({ profileJob: job, ...extra });
    const progress = (item, line) =>
      showProfilePanel(
        `<div class="progress-header"><div class="spinner" aria-hidden="true"></div><h4>${job.items.indexOf(item) + 1} de ${total}</h4></div>
        <p><strong>${xe(item.name)}</strong></p>
        <p>${xe(stopped ? "Parando depois desta empresa..." : line)}</p>`,
        [
          ["Parar", "btn-danger", (btn) => {
            stopped = true;
            btn.disabled = true;
            btn.textContent = "Parando...";
          }],
        ],
      );
    const waitCaptcha = async (item) => {
      k("error", "CAPTCHA no Google", "Resolva na aba do Maps. A coleta continua sozinha depois.");
      progress(item, "⚠ CAPTCHA detectado. Resolva na aba do Maps; a coleta retoma sozinha.");
      while (!stopped && (await onCaptcha())) await sleep(2000);
    };
    // null = parado pelo usuário antes de ler o perfil.
    const collectOne = async (item) => {
      for (let attempt = 0; attempt < 5; attempt++) {
        await ensureMapsTab();
        progress(item, "Abrindo e lendo o perfil...");
        await gotoAndWait(profileUrl(item));
        let ready = false;
        for (let t = 0; t < 30 && !ready && !(await onCaptcha()); t++) {
          ready = !!(await sendTab({ action: "ping" }));
          ready || (await sleep(700));
        }
        const resp = ready ? await sendTab({ action: "collectProfile", ids: item.ids }) : null;
        if (resp && resp.captcha) await gotoAndWait(resp.captcha);
        if (await onCaptcha()) {
          await waitCaptcha(item);
          if (stopped) return null;
        } else if (!resp || !resp.captcha) {
          return resp || { ok: false, reason: "a página não respondeu" };
        }
      }
      return { ok: false, reason: "o CAPTCHA continuou aparecendo" };
    };

    try {
      await save();
      const queue = job.items.filter((x) => x.status === "pendente");
      for (let q = 0; q < queue.length && !stopped; q++) {
        const item = queue[q];
        const resp = await collectOne(item);
        if (!resp) break;
        const extra = {};
        if (resp.ok) {
          const key = storedKey(item.ids.key);
          const collectedAt = PU.isoDate(Date.now());
          const old = (await chrome.storage.local.get(key))[key];
          // Nova tentativa no mesmo dia: não troca um dado já lido por "não carregou".
          if (old && old.collectedAt === collectedAt) {
            resp.missing.forEach((f) => (resp.fields[f] = old.fields[f]));
          }
          const missing = (f) => resp.fields[f] === PU.NAO_CARREGOU;
          item.missing = resp.missing.filter(missing);
          item.status = resp.retry.some(missing) ? "incompleto" : "completo";
          extra[key] = { fields: resp.fields, collectedAt, complete: item.status === "completo" };
        } else {
          item.status = "falhou";
          item.reason = resp.reason;
        }
        await save(extra);
        // Um incompleto só conta se o mesmo campo faltar em todos: aí é a página, não a empresa.
        const lost = item.status === "falhou" ? PU.PROFILE_FIELDS : item.status === "completo" ? [] : item.missing;
        const still = common.filter((f) => lost.includes(f));
        common = still.length ? still : lost;
        failures = !lost.length ? 0 : still.length ? failures + 1 : 1;
        if (failures >= 5) {
          const what = common.length < PU.PROFILE_FIELDS.length ? `não trouxeram: ${common.join(", ")}` : "falharam";
          warning = `Parei porque 5 perfis seguidos ${what}. O Google provavelmente mudou a página ou limitou a sua conta.`;
          k("error", "Coleta interrompida", warning);
          break;
        }
        if (q < queue.length - 1 && !stopped) {
          progress(queue[q + 1], "Pausa antes do próximo perfil...");
          for (const end = Date.now() + 3000 + Math.random() * 3000; Date.now() < end && !stopped; ) await sleep(200);
        }
      }
    } catch (err) {
      console.error("Profile run failed:", err);
      warning = `A coleta parou por um erro: ${err.message}`;
    } finally {
      r = !1;
      e.disabled = !1;
    }
    showProfileSummary(job, warning);
  }

  function showProfileSummary(job, warning = "") {
    const by = (...status) => job.items.filter((x) => status.includes(x.status));
    const pending = by("pendente");
    const again = by("falhou", "incompleto");
    const missing = {};
    job.items.forEach((x) => (x.missing || []).forEach((f) => (missing[f] = (missing[f] || 0) + 1)));
    const redo = (items) => {
      items.forEach((x) => Object.assign(x, { status: "pendente", missing: [], reason: "" }));
      return runProfiles(job);
    };
    const actions = [["Fechar", "btn-secondary", closeProfilePanel]];
    again.length && actions.unshift([`Tentar de novo só os que falharam (${again.length})`, "btn-secondary", () => redo(again)]);
    pending.length && actions.unshift([`Continuar (faltam ${pending.length})`, "btn-primary", () => runProfiles(job)]);
    showProfilePanel(
      `<h4>${pending.length ? "Coleta de perfis pausada" : "Coleta de perfis concluída"}</h4>
      ${warning ? `<p>⚠ ${xe(warning)}</p>` : ""}
      <p><strong>${by("completo").length}</strong> de ${job.items.length} completos${by("incompleto").length ? `, ${by("incompleto").length} incompletos` : ""}${by("falhou").length ? `, ${by("falhou").length} falharam` : ""}${pending.length ? `, ${pending.length} pendentes` : ""}.</p>
      ${Object.keys(missing).length ? `<p>Campos que não carregaram:</p><ul>${Object.entries(missing).map(([f, count]) => `<li>${xe(f)}: ${count}</li>`).join("")}</ul>` : ""}
      ${by("falhou").length ? `<p>Perfis que falharam:</p><ul>${by("falhou").map((x) => `<li>${xe(x.name)}: ${xe(x.reason || "")}</li>`).join("")}</ul>` : ""}`,
      actions,
    );
  }

  // Coleta interrompida (painel ou Chrome fechado): oferece continuar de onde parou.
  chrome.storage.local.get("profileJob").then(({ profileJob }) => {
    if (!r && profileJob && profileJob.items.some((x) => x.status === "pendente")) showProfileSummary(profileJob);
  });
  function ge(e) {
    n.innerHTML = `\n      <div class="empty-state fade-in" role="alert">\n        <span class="material-symbols-outlined empty-state-icon" aria-hidden="true" style="color: var(--color-error);">error</span>\n        <h3>${xe(e)}</h3>\n        <p>Please try again or check the original tab for any issues.</p>\n      </div>\n    `;
  }
  function be(e, a = !1) {
    if ((console.log("Displaying results:", e), 0 === e.length))
      return void ge("No companies found.");
    const o = (function (e) {
      return e.map((e) => {
        const t = { ...e };
        t["Business Name"] && (t["Business Name"] = ProfileUtils.cleanName(t["Business Name"]));
        ["Latitude", "Longitude", "Review Snippet", "Appearances"].forEach(
          (k) => delete t[k],
        );
        if (t["Review Count"]) {
          const e = String(t["Review Count"])
              .replace(/^\(/, "")
              .replace(/\)$/, "")
              .replace(/,/g, "")
              .trim(),
            n = parseInt(e, 10);
          t["Review Count"] = isNaN(n) ? 0 : n;
        }
        return t;
      });
    })(e);
    m = o;
    const freshRun = !!runStartedAt;
    if (runStartedAt) {
      runInfo = `⏱ Tempo total: ${fmtDur(Date.now() - runStartedAt)}${runDetails ? " · " + runDetails : ""}`;
      runStartedAt = null;
      runDetails = "";
      clearInterval(tickTimer);
    }
    chrome.storage.local.set({ lastResults: { items: o, query: g, savedAt: Date.now(), runInfo } });
    freshRun && autoSave(o);
    const s = ye(o);
    p = s;
    const i = he(o, s),
      r = toJson(o);
    y = r;
    const l = we(o, s),
      d = a ? '<span class="stopped-indicator">(Stopped early)</span>' : "",
      c = h
        .map(
          (e) =>
            `<option value="${e.listId}">${xe(e.name)} (${e.itemCount} items)</option>`,
        )
        .join("");
    let u = `\n      <div class="results-header fade-in">\n        <div class="results-info">\n          <span class="material-symbols-outlined" aria-hidden="true">analytics</span>\n          <span>Found <strong>${e.length}</strong> companies with <strong>${s.length}</strong> data fields ${d}</span>${runInfo ? `<br><small>${xe(runInfo)}</small>` : ""}\n        </div>\n        <div class="results-actions">\n          <button id="completeProfilesBtn" class="btn btn-primary"><span class="material-symbols-outlined" aria-hidden="true">fact_check</span><span>Completar perfis</span></button>\n          <button id="exportCrmBtn" class="btn btn-secondary"><span class="material-symbols-outlined" aria-hidden="true">contacts</span><span>Exportar para o CRM</span></button>\n          <div class="dropdown">\n            <button id="copyAsButton" class="btn btn-success dropdown-toggle" aria-label="Copy data in selected format" aria-haspopup="true" aria-expanded="false">\n              <span class="material-symbols-outlined" aria-hidden="true">content_copy</span>\n              <span>Copy As</span>\n              <span class="material-symbols-outlined dropdown-arrow" aria-hidden="true">arrow_drop_down</span>\n            </button>\n            <div class="dropdown-menu" role="menu" aria-labelledby="copyAsButton">\n              <button class="dropdown-item" role="menuitem" data-action="copy-csv">\n                <span class="material-symbols-outlined" aria-hidden="true">description</span>\n                <span>CSV</span>\n              </button>\n              <button class="dropdown-item" role="menuitem" data-action="copy-json">\n                <span class="material-symbols-outlined" aria-hidden="true">data_object</span>\n                <span>JSON</span>\n              </button>\n              <button class="dropdown-item" role="menuitem" data-action="copy-excel">\n                <span class="material-symbols-outlined" aria-hidden="true">table_view</span>\n                <span>Excel (TSV)</span>\n              </button>\n            </div>\n          </div>\n\n          <div class="dropdown">\n            <button id="downloadAsButton" class="btn dropdown-toggle" aria-label="Download data in selected format" aria-haspopup="true" aria-expanded="false">\n              <span class="material-symbols-outlined" aria-hidden="true">download</span>\n              <span>Download As</span>\n              <span class="material-symbols-outlined dropdown-arrow" aria-hidden="true">arrow_drop_down</span>\n            </button>\n            <div class="dropdown-menu" role="menu" aria-labelledby="downloadAsButton">\n              <button class="dropdown-item" role="menuitem" data-action="download-csv">\n                <span class="material-symbols-outlined" aria-hidden="true">description</span>\n                <span>CSV</span>\n              </button>\n              <button class="dropdown-item" role="menuitem" data-action="download-json">\n                <span class="material-symbols-outlined" aria-hidden="true">data_object</span>\n                <span>JSON</span>\n              </button>\n              <button class="dropdown-item" role="menuitem" data-action="download-xlsx">\n                <span class="material-symbols-outlined" aria-hidden="true">table_view</span>\n                <span>Excel (XLSX)</span>\n              </button>\n            </div>\n          </div>\n        </div>\n      </div>\n\n      <div class="list-selector-row fade-in">\n        <label for="listSelector">\n          <span class="material-symbols-outlined" style="vertical-align: middle; font-size: 18px;">playlist_add</span>\n          Save to List:\n        </label>\n        <select class="list-selector" id="listSelector">\n          <option value="">Select a list...</option>\n          ${c}\n        </select>\n        <button class="btn-new-list" id="newListFromResults">\n          <span class="material-symbols-outlined">add</span>\n          New List\n        </button>\n        <button class="btn btn-primary btn-small btn-add-to-list" id="addToListBtn" ${f ? "" : "disabled"}>\n          <span class="material-symbols-outlined">playlist_add_check</span>\n          Add to List\n        </button>\n      </div>\n\n      <div class="columns-info fade-in">\n        <strong>Data Fields:</strong> ${s.join(", ")}\n      </div>\n\n      <div class="view-tabs fade-in" role="tablist" aria-label="Data view options">\n        <button id="tableViewTab" class="tab-button active" role="tab" aria-selected="true" aria-controls="tableView">\n          <span class="material-symbols-outlined" aria-hidden="true">table_chart</span>\n          <span>Table View</span>\n        </button>\n        <button id="jsonViewTab" class="tab-button" role="tab" aria-selected="false" aria-controls="jsonView">\n          <span class="material-symbols-outlined" aria-hidden="true">data_object</span>\n          <span>JSON View</span>\n        </button>\n      </div>\n\n      <div id="viewContent" class="view-content fade-in">\n        <div id="tableView" class="view-panel active" role="tabpanel" aria-labelledby="tableViewTab">\n          <div class="table-container">\n            <div class="table-wrapper results-table-container">\n              ${l}\n            </div>\n          </div>\n        </div>\n        <div id="jsonView" class="view-panel" role="tabpanel" aria-labelledby="jsonViewTab" hidden>\n          <div class="json-container">\n            <pre class="json-display"><code>${xe(r)}</code></pre>\n          </div>\n        </div>\n      </div>\n    `;
    ((n.innerHTML = u),
      (t.style.display = "inline-flex"),
      document.getElementById("completeProfilesBtn").addEventListener("click", () => openProfiles(m, g)),
      document.getElementById("exportCrmBtn").addEventListener("click", () => exportCrm(m, g)),
      Le(),
      (function () {
        const e = document.getElementById("tableViewTab"),
          t = document.getElementById("jsonViewTab"),
          n = document.getElementById("tableView"),
          a = document.getElementById("jsonView");
        (e &&
          (e.addEventListener("click", function () {
            ke("table", e, t, n, a);
          }),
          e.addEventListener("keydown", function (o) {
            ("Enter" !== o.key && " " !== o.key) ||
              (o.preventDefault(), ke("table", e, t, n, a));
          })),
          t &&
            (t.addEventListener("click", function () {
              ke("json", e, t, n, a);
            }),
            t.addEventListener("keydown", function (o) {
              ("Enter" !== o.key && " " !== o.key) ||
                (o.preventDefault(), ke("json", e, t, n, a));
            })));
      })(),
      (function (e, t) {
        (document.querySelectorAll(".dropdown").forEach((n) => {
          const a = n.querySelector(".dropdown-toggle"),
            o = n.querySelector(".dropdown-menu"),
            s = n.querySelectorAll(".dropdown-item");
          a &&
            o &&
            (a.addEventListener("click", function (e) {
              e.stopPropagation();
              const t = o.classList.contains("show");
              (document.querySelectorAll(".dropdown-menu.show").forEach((e) => {
                e.classList.remove("show");
                const t = e.previousElementSibling;
                t && t.setAttribute("aria-expanded", "false");
              }),
                t
                  ? (o.classList.remove("show"),
                    a.setAttribute("aria-expanded", "false"))
                  : (o.classList.add("show"),
                    a.setAttribute("aria-expanded", "true"),
                    s[0]?.focus()));
            }),
            s.forEach((n) => {
              n.addEventListener("click", function (n) {
                (n.stopPropagation(),
                  (function (e, t, n, a) {
                    const o = a.innerHTML;
                    switch (e) {
                      case "copy-csv":
                        navigator.clipboard
                          .writeText(t)
                          .then(function () {
                            ((a.innerHTML =
                              '<span class="material-symbols-outlined" aria-hidden="true">check_circle</span><span>Copied!</span>'),
                              setTimeout(() => {
                                a.innerHTML = o;
                              }, 2e3));
                          })
                          .catch(function (e) {
                            (console.error("Copy failed:", e),
                              (a.innerHTML =
                                '<span class="material-symbols-outlined" aria-hidden="true">error</span><span>Copy failed</span>'),
                              setTimeout(() => {
                                a.innerHTML = o;
                              }, 2e3));
                          });
                        break;
                      case "copy-json":
                        navigator.clipboard
                          .writeText(n)
                          .then(function () {
                            ((a.innerHTML =
                              '<span class="material-symbols-outlined" aria-hidden="true">check_circle</span><span>Copied!</span>'),
                              setTimeout(() => {
                                a.innerHTML = o;
                              }, 2e3));
                          })
                          .catch(function (e) {
                            (console.error("Copy failed:", e),
                              (a.innerHTML =
                                '<span class="material-symbols-outlined" aria-hidden="true">error</span><span>Copy failed</span>'),
                              setTimeout(() => {
                                a.innerHTML = o;
                              }, 2e3));
                          });
                        break;
                      case "copy-excel":
                        const e = (function (e, t) {
                          let n = t.map((e) => fe(e)).join("\t") + "\n";
                          return (
                            e.forEach((e) => {
                              const a = t.map((t) => {
                                const n = ProfileUtils.cellValue(e[t]);
                                return fe(String(n));
                              });
                              n += a.join("\t") + "\n";
                            }),
                            n
                          );
                        })(m, p);
                        navigator.clipboard
                          .writeText(e)
                          .then(function () {
                            ((a.innerHTML =
                              '<span class="material-symbols-outlined" aria-hidden="true">check_circle</span><span>Copied!</span>'),
                              setTimeout(() => {
                                a.innerHTML = o;
                              }, 2e3));
                          })
                          .catch(function (e) {
                            (console.error("Copy failed:", e),
                              (a.innerHTML =
                                '<span class="material-symbols-outlined" aria-hidden="true">error</span><span>Copy failed</span>'),
                              setTimeout(() => {
                                a.innerHTML = o;
                              }, 2e3));
                          });
                        break;
                      case "download-csv":
                        (Te(t, ve("csv")),
                          (a.innerHTML =
                            '<span class="material-symbols-outlined" aria-hidden="true">check_circle</span><span>Downloaded!</span>'),
                          setTimeout(() => {
                            a.innerHTML = o;
                          }, 2e3));
                        break;
                      case "download-json":
                        (Se(n, ve("json")),
                          (a.innerHTML =
                            '<span class="material-symbols-outlined" aria-hidden="true">check_circle</span><span>Downloaded!</span>'),
                          setTimeout(() => {
                            a.innerHTML = o;
                          }, 2e3));
                        break;
                      case "download-xlsx":
                        (Ce(m, p, ve("xlsx")),
                          (a.innerHTML =
                            '<span class="material-symbols-outlined" aria-hidden="true">check_circle</span><span>Downloaded!</span>'),
                          setTimeout(() => {
                            a.innerHTML = o;
                          }, 2e3));
                    }
                  })(this.getAttribute("data-action"), e, t, a),
                  o.classList.remove("show"),
                  a.setAttribute("aria-expanded", "false"));
              });
            }),
            o.addEventListener("keydown", function (e) {
              const t = document.activeElement,
                n = Array.from(s),
                i = n.indexOf(t);
              "ArrowDown" === e.key
                ? (e.preventDefault(), n[(i + 1) % n.length].focus())
                : "ArrowUp" === e.key
                  ? (e.preventDefault(),
                    n[(i - 1 + n.length) % n.length].focus())
                  : "Escape" === e.key &&
                    (e.preventDefault(),
                    o.classList.remove("show"),
                    a.setAttribute("aria-expanded", "false"),
                    a.focus());
            }));
        }),
          document.addEventListener("click", function () {
            document.querySelectorAll(".dropdown-menu.show").forEach((e) => {
              e.classList.remove("show");
              const t = e.previousElementSibling;
              t && t.setAttribute("aria-expanded", "false");
            });
          }));
      })(i, r),
      (function () {
        const e = document.getElementById("listSelector"),
          t = document.getElementById("newListFromResults"),
          n = document.getElementById("addToListBtn");
        (e &&
          (e.addEventListener("change", function () {
            ((f = this.value || null), n && (n.disabled = !f));
          }),
          f && ((e.value = f), n && (n.disabled = !1))),
          t &&
            t.addEventListener("click", function () {
              Y(!0);
            }),
          n && n.addEventListener("click", se));
      })());
  }
  // O Place ID fica nos dados salvos (identifica a empresa), mas não aparece na tela nem
  // nas exportações comuns.
  const toJson = (items) => JSON.stringify(items, (k, v) => (k === "Place ID" ? undefined : v), 2);
  function ye(e) {
    const t = new Set();
    e.forEach((e) => {
      Object.keys(e).forEach((e) => {
        t.add(e);
      });
    });
    t.delete("Place ID");
    const n = [];
    return (
      [
        "Position",
        "Organic Rank",
        "Rating",
        "Review Count",
        "Google Maps URL",
        "Business Name",
        "Category",
        "Secondary Categories",
        "Website",
        "Address",
        "Phone Number",
        "Search Term",
        "Search Location",
        "Extraction Date",
      ].forEach((e) => {
        t.has(e) && (n.push(e), t.delete(e));
      }),
      n.push(...Array.from(t).sort()),
      n
    );
  }
  function he(e, t) {
    let n = "\ufeff";
    return (
      (n += t.map((e) => Ie(e)).join(",") + "\n"),
      e.forEach((e) => {
        const a = t.map((t) => {
          return Ie(ProfileUtils.cellValue(e[t]));
        });
        n += a.join(",") + "\n";
      }),
      n
    );
  }
  function fe(e) {
    return e
      ? String(e).replace(/\t/g, " ").replace(/\n/g, " ").replace(/\r/g, "")
      : "";
  }
  function ve(e) {
    const t = new Date().toISOString().slice(0, 19).replace(/[:.]/g, "-");
    return `${g
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9_-]/g, "")
      .substring(0, 50)}_${t}.${e}`;
  }
  function we(e, t) {
    let n = `\n      <table class="data-table" role="table" aria-label="Business data results">\n        <thead>\n          <tr role="row">\n            ${t
      .map((e) => {
        const t = c === e,
          n = t
            ? "asc" === u
              ? "arrow_upward"
              : "arrow_downward"
            : "unfold_more",
          a = t
            ? "Sorted " + ("asc" === u ? "ascending" : "descending")
            : "Not sorted";
        return `<th class="sortable" data-column="${xe(e)}" role="columnheader" tabindex="0" aria-sort="${t ? ("asc" === u ? "ascending" : "descending") : "none"}" aria-label="${xe(e)}, ${a}, click to sort">\n                <div class="th-content">\n                  <span>${xe(e)}</span>\n                  <span class="material-symbols-outlined sort-icon" aria-hidden="true">${n}</span>\n                </div>\n              </th>`;
      })
      .join("")}\n          </tr>\n        </thead>\n        <tbody>\n    `;
    return (
      e.forEach((e) => {
        ((n += '<tr role="row">'),
          t.forEach((t) => {
            const a = ProfileUtils.cellValue(e[t]),
              o = /^https?:\/\//i.test(a);
            "Google Maps URL" === t && a
              ? (n += `<td role="cell"><a href="${xe(String(a))}" target="_blank" rel="noopener noreferrer" class="table-link">Maps URL</a></td>`)
              : "Booking URL" === t && a
                ? (n += `<td role="cell"><a href="${xe(String(a))}" target="_blank" rel="noopener noreferrer" class="table-link">Booking URL</a></td>`)
                : "Website" === t && a
                  ? (n += `<td role="cell"><a href="${xe(String(a))}" target="_blank" rel="noopener noreferrer" class="table-link">Website</a></td>`)
                  : t.endsWith(" href") && o
                    ? (n += `<td role="cell"><a href="${xe(String(a))}" target="_blank" rel="noopener noreferrer" class="table-link">Link</a></td>`)
                    : (n += `<td role="cell">${xe(String(a))}</td>`);
          }),
          (n += "</tr>"));
      }),
      (n += "</tbody></table>"),
      n
    );
  }
  function Ee(e) {
    c === e ? (u = "asc" === u ? "desc" : "asc") : ((c = e), (u = "asc"));
    const t = (function (e, t, n) {
        const a = [...e];
        return (
          a.sort((e, a) => {
            let o = e[t],
              s = a[t];
            const i = null == o || "" === o,
              r = null == s || "" === s;
            if (i && r) return 0;
            if (i) return "asc" === n ? -1 : 1;
            if (r) return "asc" === n ? 1 : -1;
            if (((o = String(o)), (s = String(s)), ["Rating", "Position", "Organic Rank", "Appearances"].includes(t))) {
              const e = parseFloat(o),
                t = parseFloat(s);
              if (!isNaN(e) && !isNaN(t)) return "asc" === n ? e - t : t - e;
            }
            if ("Review Count" === t) {
              const e = o.match(/\d+/g),
                t = s.match(/\d+/g);
              if (e && t) {
                const a = parseInt(e.join("").replace(/,/g, "")),
                  o = parseInt(t.join("").replace(/,/g, ""));
                return "asc" === n ? a - o : o - a;
              }
            }
            if ("Extraction Date" === t) {
              const e = new Date(o),
                t = new Date(s);
              if (!isNaN(e) && !isNaN(t)) return "asc" === n ? e - t : t - e;
            }
            const l = o.toLowerCase().localeCompare(s.toLowerCase());
            return "asc" === n ? l : -l;
          }),
          a
        );
      })(m, c, u),
      n = we(t, p),
      a = document.querySelector(".table-wrapper");
    a && ((a.innerHTML = n), Le());
  }
  function Le() {
    document.querySelectorAll("th.sortable").forEach((e) => {
      ((e.style.cursor = "pointer"),
        e.addEventListener("click", function () {
          Ee(this.getAttribute("data-column"));
        }),
        e.addEventListener("keydown", function (e) {
          ("Enter" !== e.key && " " !== e.key) ||
            (e.preventDefault(), Ee(this.getAttribute("data-column")));
        }));
    });
  }
  function ke(e, t, n, a, o) {
    ((b = e),
      "table" === e
        ? (t.classList.add("active"),
          t.setAttribute("aria-selected", "true"),
          n.classList.remove("active"),
          n.setAttribute("aria-selected", "false"),
          a.classList.add("active"),
          a.removeAttribute("hidden"),
          o.classList.remove("active"),
          o.setAttribute("hidden", ""))
        : (n.classList.add("active"),
          n.setAttribute("aria-selected", "true"),
          t.classList.remove("active"),
          t.setAttribute("aria-selected", "false"),
          o.classList.add("active"),
          o.removeAttribute("hidden"),
          a.classList.remove("active"),
          a.setAttribute("hidden", "")));
  }
  function xe(e) {
    const t = document.createElement("div");
    return ((t.textContent = e), t.innerHTML);
  }
  const Ie = ProfileUtils.csvCell;
  function Te(e, t) {
    const n = new Blob([e], { type: "text/csv;charset=utf-8;" }),
      a = document.createElement("a"),
      o = URL.createObjectURL(n);
    (a.setAttribute("href", o),
      a.setAttribute("download", t),
      (a.style.visibility = "hidden"),
      document.body.appendChild(a),
      a.click(),
      document.body.removeChild(a),
      setTimeout(() => URL.revokeObjectURL(o), 100));
  }
  function Se(e, t) {
    const n = new Blob([e], { type: "application/json;charset=utf-8;" }),
      a = document.createElement("a"),
      o = URL.createObjectURL(n);
    (a.setAttribute("href", o),
      a.setAttribute("download", t),
      (a.style.visibility = "hidden"),
      document.body.appendChild(a),
      a.click(),
      document.body.removeChild(a),
      setTimeout(() => URL.revokeObjectURL(o), 100));
  }
  function Ce(e, t, n) {
    const a = [t];
    e.forEach((e) => {
      const n = t.map((t) => ProfileUtils.cellValue(e[t]));
      a.push(n);
    });
    const o = XLSX.utils.aoa_to_sheet(a),
      s = t.map((t) => {
        const n = Math.max(
          t.length,
          ...e.map((e) => String(ProfileUtils.cellValue(e[t])).length),
        );
        return { wch: Math.min(n + 2, 50) };
      });
    o["!cols"] = s;
    const i = XLSX.utils.book_new();
    (XLSX.utils.book_append_sheet(i, o, "Business Data"), XLSX.writeFile(i, n));
  }
});
