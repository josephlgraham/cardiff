/* Fieldcraft. Reads fivemile-fieldcraft.json, the file the almanac's One
   thing worth knowing card reads, and lays out every item: the ones in season
   now first, today's at the top, then what is still to come this season, and
   the rest of the year a season at a time. Today's item is picked by
   FA.fieldcraftForDay, the same call the almanac makes. See DECISIONS.md 103.

   Every string from the file goes in as text, and a source is linked only
   when its address is https. */
(function () {
  "use strict";

  const FA = window.FivemileAlmanac;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];
  const SEASONS = [
    { name: "Winter", months: [12, 1, 2] },
    { name: "Spring", months: [3, 4, 5] },
    { name: "Summer", months: [6, 7, 8] },
    { name: "Fall", months: [9, 10, 11] }
  ];

  function seasonIndexOf(month) {
    return SEASONS.findIndex((season) => season.months.indexOf(month) !== -1);
  }

  /* The months an item runs, as a person would say them: All year, or each
     unbroken stretch from its first month to its last, read around the turn
     of the year when it wraps, in the order the file lists them. */
  function monthSpan(months) {
    if (months.length >= 12) return "All year";
    const set = new Set(months);
    const prev = (m) => ((m + 10) % 12) + 1;
    const next = (m) => (m % 12) + 1;
    const runs = months.filter((m) => !set.has(prev(m))).map((start) => {
      let end = start;
      while (set.has(next(end))) end = next(end);
      if (start === end) return MONTHS[start - 1];
      return MONTHS[start - 1] + (next(start) === end ? " and " : " to ") + MONTHS[end - 1];
    });
    return runs.length > 1 ? runs.slice(0, -1).join(", ") + ", and " + runs[runs.length - 1] : runs[0];
  }

  /* The season an item belongs to on this page: the one holding the first of
     its months still to come, counted from next month. */
  function nextSeasonFor(item, month) {
    for (let step = 1; step <= 12; step += 1) {
      const m = ((month - 1 + step) % 12) + 1;
      if (item.months.indexOf(m) !== -1) return seasonIndexOf(m);
    }
    return seasonIndexOf(item.months[0]);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function card(item, today) {
    const box = el("div", "card-notice info");
    box.id = "fc-" + item.id;
    box.appendChild(el("p", "n-kick", today ? "Today \u00b7 " + item.kicker : item.kicker));
    box.appendChild(el("h3", "", item.title));
    box.appendChild(el("p", "", item.body));
    const foot = el("p", "n-src", monthSpan(item.months));
    (item.sources || []).forEach((source) => {
      if (!source || !/^https:\/\//.test(source.url)) return;
      foot.appendChild(document.createTextNode(" \u00b7 "));
      const link = el("a", "", source.name);
      link.href = source.url;
      link.target = "_blank";
      link.rel = "noopener";
      foot.appendChild(link);
    });
    box.appendChild(foot);
    return box;
  }

  function render(items, now) {
    const month = now.getMonth() + 1;
    const today = FA.fieldcraftForDay(items, now);
    const inSeason = FA.fieldcraftInSeason(items, now);
    const nowHost = document.getElementById("fcNow");
    nowHost.textContent = "";
    if (today) nowHost.appendChild(card(today, true));
    inSeason.forEach((item) => { if (item !== today) nowHost.appendChild(card(item, false)); });

    FA.setText("fcNowTag", MONTHS[month - 1]);
    FA.setText("fcStamp", items.length + " in all");

    const later = items.filter((item) => inSeason.indexOf(item) === -1);
    const current = seasonIndexOf(month);
    const host = document.getElementById("fcLater");
    for (let step = 0; step < 4; step += 1) {
      const index = (current + step) % 4;
      const group = later.filter((item) => nextSeasonFor(item, month) === index);
      if (!group.length) continue;
      const section = el("section", "blk");
      const hd = el("div", "hd");
      hd.appendChild(el("h2", "", step === 0 ? "Later this " + SEASONS[index].name.toLowerCase() : SEASONS[index].name));
      section.appendChild(hd);
      const stack = el("div", "stack");
      group.forEach((item) => stack.appendChild(card(item, false)));
      section.appendChild(stack);
      host.appendChild(section);
    }
  }

  async function boot() {
    FA.renderRail("fieldcraft");
    FA.renderBackLink();
    try {
      const response = await fetch("fivemile-fieldcraft.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      render(Array.isArray(data.items) ? data.items : [], new Date());
    } catch (error) {
      console.warn("Fieldcraft unavailable", error);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
