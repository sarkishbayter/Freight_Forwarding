/* Calendar and Holidays. Data: data/holidays.json (rebuilt daily by the update-holidays workflow). */
(function () {
  "use strict";

  var h = FF.h;
  var DAY_MS = 86400000;
  var WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  /* ---------- data ---------- */
  var cache = null;
  function loadData() {
    if (!cache) {
      cache = fetch("data/holidays.json?v=" + Date.now(), { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) { return d && d.countries ? d : null; })
        .catch(function () { return null; });
    }
    return cache;
  }

  var names = null;
  function cname(code) {
    try {
      if (!names) names = new Intl.DisplayNames(["en"], { type: "region" });
      return names.of(code) || code;
    } catch (e) { return code; }
  }
  function countryOptions(data) {
    return Object.keys(data.countries).map(function (c) { return { v: c, t: cname(c) + " (" + c + ")" }; })
      .sort(function (a, b) { return a.t.localeCompare(b.t); });
  }

  /* ---------- dates (all as UTC midnight, so no daylight saving surprises) ---------- */
  function z(n) { return (n < 10 ? "0" : "") + n; }
  function iso(y, m, d) { return y + "-" + z(m + 1) + "-" + z(d); }
  function utc(isoStr) { var p = isoStr.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function todayIso() { var n = new Date(); return iso(n.getFullYear(), n.getMonth(), n.getDate()); }
  function addDays(isoStr, n) { var d = new Date(utc(isoStr) + n * DAY_MS); return iso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
  function pretty(isoStr, withYear) {
    var o = { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" };
    if (withYear) o.year = "numeric";
    return new Date(utc(isoStr)).toLocaleDateString("en-GB", o);
  }
  function inDays(isoStr) {
    var n = Math.round((utc(isoStr) - utc(todayIso())) / DAY_MS);
    if (n === 0) return "Today";
    if (n === 1) return "Tomorrow";
    if (n === -1) return "Yesterday";
    return n > 0 ? "in " + n + " days" : Math.abs(n) + " days ago";
  }

  function noData(root) {
    root.appendChild(h("div", { class: "panel" },
      h("p", { class: "empty", text: "Holiday data is not available yet. In GitHub open Actions, choose Update holidays and press Run workflow, then reload this page." })));
  }
  function updated(data) {
    if (!data.generated) return null;
    return h("p", { class: "meta", text: "Updated " + new Date(data.generated).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) });
  }

  /* ---------- Calendar ---------- */
  FF.register({
    id: "calendar", group: "Time and dates", title: "Calendar",
    desc: "Month view with the public holidays of the countries you pick.",
    render: function (root) {
      loadData().then(function (data) {
        if (!data) { noData(root); return; }
        var now = new Date();
        var year = now.getFullYear(), month = now.getMonth();
        var picked = FF.store.get("cal.countries", ["LB"]).filter(function (c) { return data.countries[c]; });
        var selected = todayIso();

        var title = h("h3", { class: "cal-title" });
        var chipsBox = h("div", { class: "cal-chips" });
        var grid = h("div", { class: "cal-grid", role: "grid" });
        var dayBox = h("div", { class: "panel cal-day-box" });
        var listBox = h("div");
        var add = FF.select([{ v: "", t: "Add a country..." }].concat(countryOptions(data)), "", { "aria-label": "Add a country" });

        function holidaysOn(day) {
          var out = [];
          picked.forEach(function (c) {
            data.countries[c].forEach(function (e) { if (e[0] === day) out.push({ c: c, n: e[1] }); });
          });
          return out;
        }
        function save() { FF.store.set("cal.countries", picked); }

        function paintChips() {
          FF.clear(chipsBox);
          picked.forEach(function (c) {
            chipsBox.appendChild(h("span", { class: "cal-chip" }, cname(c),
              h("button", { type: "button", "aria-label": "Remove " + cname(c), text: "×", onclick: function () { picked.splice(picked.indexOf(c), 1); save(); paint(); } })));
          });
          if (!picked.length) chipsBox.appendChild(h("span", { class: "meta", text: "No country selected." }));
        }

        function paint() {
          paintChips();
          title.textContent = new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
          FF.clear(grid);
          WEEK.forEach(function (w) { grid.appendChild(h("div", { class: "cal-head", text: w })); });
          var first = new Date(Date.UTC(year, month, 1));
          var lead = (first.getUTCDay() + 6) % 7;
          var start = addDays(iso(year, month, 1), -lead);
          var today = todayIso();
          var monthRows = [];
          for (var i = 0; i < 42; i++) {
            var day = addDays(start, i), dm = +day.slice(5, 7) - 1;
            if (i >= 35 && dm !== month) break;
            var hs = holidaysOn(day);
            if (dm === month) hs.forEach(function (x) { monthRows.push([day, x]); });
            var cell = h("button", { type: "button", class: "cal-cell" + (dm !== month ? " other" : "") + (day === today ? " today" : "") + (day === selected ? " sel" : "") + (hs.length ? " has" : ""), "aria-label": pretty(day, true) + (hs.length ? ", " + hs.length + " holiday" + (hs.length > 1 ? "s" : "") : ""),
              onclick: (function (d) { return function () { selected = d; var m = +d.slice(5, 7) - 1; if (m !== month) { month = m; year = +d.slice(0, 4); } paint(); }; })(day) },
              h("span", { class: "n", text: String(+day.slice(8, 10)) }));
            hs.slice(0, 2).forEach(function (x) { cell.appendChild(h("span", { class: "ev", title: cname(x.c) + ": " + x.n, text: x.c + " " + x.n })); });
            if (hs.length > 2) cell.appendChild(h("span", { class: "ev more", text: "+" + (hs.length - 2) + " more" }));
            if (hs.length) cell.appendChild(h("span", { class: "dot", "aria-hidden": "true" }));
            grid.appendChild(cell);
          }
          // selected day
          FF.clear(dayBox);
          var sel = holidaysOn(selected);
          dayBox.appendChild(h("h3", { text: pretty(selected, true) + (selected === today ? " (today)" : "") }));
          if (!sel.length) dayBox.appendChild(h("p", { class: "meta", text: picked.length ? "No holiday in the selected countries." : "Pick a country to see its holidays." }));
          else sel.forEach(function (x) { dayBox.appendChild(h("p", { class: "cal-line" }, h("strong", { text: cname(x.c) }), " " + x.n)); });
          // month list
          FF.clear(listBox);
          if (monthRows.length) {
            listBox.appendChild(h("h3", { text: "Holidays this month" }));
            listBox.appendChild(FF.table(["Date", "Country", "Holiday"], monthRows.map(function (r) { return [pretty(r[0]), cname(r[1].c), r[1].n]; })));
          }
        }

        function step(n) { month += n; if (month < 0) { month = 11; year--; } if (month > 11) { month = 0; year++; } paint(); }
        add.addEventListener("change", function () { if (add.value && picked.indexOf(add.value) < 0) { picked.push(add.value); save(); } add.value = ""; paint(); });

        root.appendChild(h("div", { class: "panel" },
          h("div", { class: "cal-bar" },
            h("button", { type: "button", class: "btn ghost small", text: "Previous", onclick: function () { step(-1); } }),
            title,
            h("button", { type: "button", class: "btn ghost small", text: "Next", onclick: function () { step(1); } }),
            h("button", { type: "button", class: "btn small", text: "Today", onclick: function () { var n = new Date(); year = n.getFullYear(); month = n.getMonth(); selected = todayIso(); paint(); } })),
          h("div", { class: "cal-pick" }, chipsBox, add),
          grid));
        root.appendChild(dayBox);
        root.appendChild(listBox);
        var u = updated(data); if (u) root.appendChild(u);
        paint();
      });
    }
  });

  /* ---------- Holidays ---------- */
  FF.register({
    id: "holidays", group: "Time and dates", title: "Holidays",
    desc: "Public holidays in every country, updated daily.",
    render: function (root) {
      loadData().then(function (data) {
        if (!data) { noData(root); return; }
        var codes = Object.keys(data.countries);

        /* upcoming, all countries */
        function upcoming() {
          var wrap = h("div");
          var range = FF.select([{ v: "0", t: "Today" }, { v: "7", t: "Next 7 days" }, { v: "30", t: "Next 30 days" }, { v: "90", t: "Next 90 days" }], "30", { "aria-label": "Period" });
          var country = FF.select([{ v: "", t: "All countries" }].concat(countryOptions(data)), "", { "aria-label": "Country" });
          var q = h("input", { type: "text", placeholder: "Search a holiday or country", "aria-label": "Search", autocomplete: "off" });
          var out = h("div");
          function paint() {
            FF.clear(out);
            var from = todayIso(), to = addDays(from, +range.value), term = q.value.trim().toLowerCase(), rows = [], seen = {};
            codes.forEach(function (c) {
              if (country.value && c !== country.value) return;
              var nm = cname(c);
              data.countries[c].forEach(function (e) {
                if (e[0] < from || e[0] > to) return;
                if (term && (nm + " " + c + " " + e[1]).toLowerCase().indexOf(term) < 0) return;
                rows.push([e[0], nm, c, e[1]]); seen[c] = true;
              });
            });
            rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1].localeCompare(b[1]); });
            out.appendChild(h("div", { class: "stats" },
              FF.stat("Holidays", String(rows.length)),
              FF.stat("Countries", String(Object.keys(seen).length))));
            if (!rows.length) { out.appendChild(h("p", { class: "empty", text: "No holidays found." })); return; }
            out.appendChild(FF.table(["Date", "When", "Country", "Holiday"], rows.map(function (r) {
              return [pretty(r[0]), inDays(r[0]), h("span", null, h("strong", { text: r[1] }), " " + r[2]), r[3]];
            })));
          }
          [range, country].forEach(function (c) { c.addEventListener("change", paint); });
          q.addEventListener("input", paint);
          wrap.appendChild(h("div", { class: "row3" }, FF.field("Period", range), FF.field("Country", country), FF.field("Search", q)));
          wrap.appendChild(out);
          paint();
          return wrap;
        }

        /* one country, whole year */
        function byCountry() {
          var wrap = h("div");
          var start = FF.store.get("hol.country", "LB");
          if (!data.countries[start]) start = codes[0];
          var country = FF.select(countryOptions(data), start, { "aria-label": "Country" });
          var yrs = (data.years || []).map(String);
          var yNow = String(new Date().getFullYear());
          var year = FF.select(yrs, yrs.indexOf(yNow) > -1 ? yNow : yrs[0], { "aria-label": "Year" });
          var out = h("div");
          function paint() {
            FF.clear(out);
            FF.store.set("hol.country", country.value);
            var list = data.countries[country.value] || [], t = todayIso();
            var next = null;
            list.forEach(function (e) { if (!next && e[0] >= t) next = e; });
            if (next) out.appendChild(h("div", { class: "headline" }, h("span", { class: "cap", text: "Next holiday in " + cname(country.value) }), h("div", { class: "big", style: "font-size:1.7rem" }, next[1]), h("span", { text: pretty(next[0], true) + ", " + inDays(next[0]).toLowerCase() })));
            var rows = list.filter(function (e) { return e[0].slice(0, 4) === year.value; });
            out.appendChild(h("p", { class: "meta", text: rows.length + " holidays in " + year.value }));
            out.appendChild(FF.table(["Date", "Holiday", "When"], rows.map(function (e) { return [pretty(e[0], true), e[1], inDays(e[0])]; })));
          }
          [country, year].forEach(function (c) { c.addEventListener("change", paint); });
          wrap.appendChild(h("div", { class: "row" }, FF.field("Country", country), FF.field("Year", year)));
          wrap.appendChild(out);
          paint();
          return wrap;
        }

        root.appendChild(h("div", { class: "panel" }, FF.tabs([
          { id: "up", title: "Upcoming worldwide", render: upcoming },
          { id: "by", title: "By country", render: byCountry }
        ], "up")));
        var u = updated(data); if (u) root.appendChild(u);
      });
    }
  });
  /* ---------- home page: upcoming holidays under the live clocks ---------- */
  var homeBox = document.getElementById("home-holidays");
  if (homeBox) loadData().then(function (data) {
    if (!data) return;
    var picked = FF.store.get("cal.countries", ["LB"]).filter(function (c) { return data.countries[c]; });
    var head = h("h2", { class: "home-h", text: "Upcoming holidays" });
    var chips = h("div", { class: "cal-chips" });
    var add = FF.select([{ v: "", t: "Add a country..." }].concat(countryOptions(data)), "", { "aria-label": "Add a country" });
    var out = h("div");
    var todayN = 0;
    var T0 = todayIso();
    Object.keys(data.countries).forEach(function (c) { if (data.countries[c].some(function (e) { return e[0] === T0; })) todayN++; });

    function paint() {
      FF.clear(chips); FF.clear(out);
      picked.forEach(function (c) {
        chips.appendChild(h("span", { class: "cal-chip" }, cname(c),
          h("button", { type: "button", "aria-label": "Remove " + cname(c), text: "×", onclick: function () { picked.splice(picked.indexOf(c), 1); FF.store.set("cal.countries", picked); paint(); } })));
      });
      var from = todayIso(), to = addDays(from, 60), rows = [];
      picked.forEach(function (c) {
        data.countries[c].forEach(function (e) { if (e[0] >= from && e[0] <= to) rows.push([e[0], c, e[1]]); });
      });
      rows.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
      if (!picked.length) out.appendChild(h("p", { class: "meta", text: "Add a country to see its next holidays." }));
      else if (!rows.length) out.appendChild(h("p", { class: "meta", text: "No holiday in the next 60 days." }));
      else out.appendChild(h("div", { class: "home-hol" }, rows.slice(0, 8).map(function (r) {
        var d = new Date(utc(r[0]));
        return h("div", { class: "hh" + (r[0] === from ? " now" : "") },
          h("div", { class: "hh-date" }, h("strong", { text: String(d.getUTCDate()) }), h("span", { text: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }) })),
          h("div", { class: "hh-txt" }, h("strong", { text: r[2] }), h("span", { text: cname(r[1]) + ", " + inDays(r[0]).toLowerCase() })));
      })));
    }
    add.addEventListener("change", function () { if (add.value && picked.indexOf(add.value) < 0) { picked.push(add.value); FF.store.set("cal.countries", picked); } add.value = ""; paint(); });
    homeBox.className = "home-holidays";
    homeBox.appendChild(h("div", { class: "home-top" }, head,
      h("div", { class: "home-links" },
        h("a", { href: "#/calendar", text: "Calendar" }), h("a", { href: "#/holidays", text: "All countries" }))));
    homeBox.appendChild(h("p", { class: "meta", text: todayN + (todayN === 1 ? " country has" : " countries have") + " a public holiday today." }));
    homeBox.appendChild(h("div", { class: "cal-pick" }, chips, add));
    homeBox.appendChild(out);
    paint();
  });
})();
