// U-05 analysis (2026-11-09): "Core workflow is usable without pointer or color alone", read through computed styles and Chromium's own accessibility tree. Look only: the only things done to the app are
// opening a synthetic drawing and moving between screens (tabs and sub-tabs, Settings and its Escape); nothing is saved, sent or deleted, and no source file is edited.
// What is measured on each screen, at 1280x800 and 834x1112:
//  - NAMES: Chromium's accessibility tree (CDP Accessibility.getFullAXTree): every visible interactive node with an EMPTY name, a symbol-only or one-character name, and the names used four or more times; plus "label in name"
//    (WCAG 2.5.3): a control whose aria-label does not contain its own visible text.
//  - FOCUS: every focusable control is focused after a real Tab key press set the keyboard modality; its computed style is compared before and after; the indicator is classed outline / shadow / change-only / none, its
//    thickness and its contrast against the background it sits on are measured (WCAG 2.4.7, 2.4.11, 1.4.11: at least 2 px and 3:1), and whether the focused control is covered by another element or its outline is cut by a clipping ancestor.
//  - TEXT CONTRAST: every visible text element, colour (with the opacity of its ancestors) against the composited background, 4.5:1 (3:1 for large text); a background IMAGE or gradient makes a reading uncertain and is counted, not judged.
//  - NON-TEXT CONTRAST: text fields, selects and areas: border (or fill) against the background around them, 3:1; icon-only buttons: glyph colour against background, 3:1.
//  - COLOUR ALONE (WCAG 1.4.1): groups of siblings whose aria-pressed / aria-selected / aria-current / aria-checked differ and whose computed style differs in colour properties only (no weight, border, underline, outline or content difference).
//  - STRUCTURE: lang, title, landmarks, headings (levels, skipped levels), dialogs and their names.
// Usage: node a11y-scan.mjs <baseUrl> --tag=<name>      writes a11y-scan-<tag>.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const forced = argv.includes("--forced"); // forced colors emulation: only the state groups and the structure are reported
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const SEQ = [["Drawings"], ["Takeoff"], ["Takeoff", "Quantities & components"], ["Design"], ["Design", "Architectural workspace"], ["Visualise"], ["Estimate"], ["Checks"], ["Settings"]];
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/></svg>';
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");

// ---- in the page: contrast, focus, colour alone, structure -------------------------------------------------------------------------------------------------------------------------------
const PAGE_SCAN = (maxFocus) => {
  const parse = (value) => {
    if (!value || value === "transparent") return [0, 0, 0, 0];
    let m = /^rgba?\(([^)]+)\)$/.exec(value);
    if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    m = /^color\(srgb ([^)]+)\)$/.exec(value);
    if (m) { const p = m[1].split(/[ /]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
    return null;
  };
  const over = (top, bottom) => { const a = top[3] + bottom[3] * (1 - top[3]); if (a === 0) return [0, 0, 0, 0]; return [0, 1, 2].map((i) => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a).concat([a]); };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  /** The colour behind an element: ancestors' backgrounds blended from the first opaque one down. uncertain = a background image or gradient was met. */
  const backdrop = (el) => {
    const layers = []; let uncertain = false;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage && s.backgroundImage !== "none") uncertain = true;
      const c = parse(s.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let base = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return { color: base, uncertain };
  };
  const effOpacity = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
  const vis = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !el.closest('[hidden], [aria-hidden="true"], [inert]'); };
  const hint = (el) => el.tagName.toLowerCase() + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  const disabled = (el) => el.closest(":disabled, [aria-disabled=true], fieldset:disabled"); // a control inside a disabled button is an inactive component too
  const inDetailsClosed = (el) => { const d = el.closest("details"); return d && !d.open && !el.closest("summary"); };
  const result = {};

  // TEXT CONTRAST
  const textEls = [...document.querySelectorAll("body *")].filter((el) => ![...el.childNodes].every((n) => n.nodeType !== 3 || !n.textContent.trim()) && vis(el) && !disabled(el) && !inDetailsClosed(el) && !["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName));
  const fails = [], pairs = new Set(); let uncertain = 0, judged = 0, minRatio = 99;
  for (const el of textEls) {
    const s = getComputedStyle(el), fg0 = parse(s.color); if (!fg0) continue;
    const bd = backdrop(el); if (bd.uncertain) { uncertain += 1; continue; }
    const alpha = fg0[3] * effOpacity(el);
    const fg = over([fg0[0], fg0[1], fg0[2], alpha], bd.color);
    const size = parseFloat(s.fontSize), bold = Number(s.fontWeight) >= 700, large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5, r = ratio(fg, bd.color); judged += 1; minRatio = Math.min(minRatio, r);
    if (r < need) {
      const key = hint(el) + "|" + s.color + "|" + s.backgroundColor;
      if (!pairs.has(key)) {
        pairs.add(key); const opac = effOpacity(el), plain = over([fg0[0], fg0[1], fg0[2], fg0[3]], bd.color);
        fails.push({ el: hint(el), text: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 36), ratio: +r.toFixed(2), need, size, fg: s.color, bg: "rgb(" + bd.color.slice(0, 3).map(Math.round).join(",") + ")", opacity: +opac.toFixed(2), ratioIgnoringOpacity: +ratio(plain, bd.color).toFixed(2) });
      }
    }
  }
  fails.sort((a, b) => a.ratio - b.ratio);
  result.textContrast = { textElements: textEls.length, judged, uncertainBackground: uncertain, failingDistinct: fails.length, minRatio: +minRatio.toFixed(2), worst: fails.slice(0, 8) };

  // NON-TEXT CONTRAST
  const fields = [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea")].filter((el) => vis(el) && !disabled(el) && !inDetailsClosed(el));
  const fieldFails = []; let fieldMin = 99;
  for (const el of fields) {
    const s = getComputedStyle(el), around = backdrop(el.parentElement || el), own = parse(s.backgroundColor) ?? [0, 0, 0, 0];
    const bw = parseFloat(s.borderTopWidth) || 0, bc = parse(s.borderTopColor), hasBorder = bw > 0 && s.borderTopStyle !== "none" && bc && bc[3] > 0;
    const edge = hasBorder ? over(bc, around.color) : own[3] > 0 ? over(own, around.color) : null;
    const r = edge ? ratio(edge, around.color) : 1; fieldMin = Math.min(fieldMin, r);
    if (r < 3) fieldFails.push({ el: hint(el), label: (el.getAttribute("aria-label") || el.placeholder || el.name || "").slice(0, 30), ratio: +r.toFixed(2), border: hasBorder ? s.borderTopColor : "none", width: bw });
  }
  const iconOnly = [...document.querySelectorAll("button, [role=button], a[href]")].filter((el) => vis(el) && !disabled(el) && !(el.textContent || "").trim() && el.querySelector("svg, img"));
  const iconFails = []; let iconMin = 99;
  for (const el of iconOnly) { const bd = backdrop(el), fg0 = parse(getComputedStyle(el).color); if (!fg0 || bd.uncertain) continue; const r = ratio(over([fg0[0], fg0[1], fg0[2], fg0[3] * effOpacity(el)], bd.color), bd.color); iconMin = Math.min(iconMin, r); if (r < 3) { const sv = el.querySelector("svg"), ss = sv ? getComputedStyle(sv) : null; iconFails.push({ el: hint(el), label: (el.getAttribute("aria-label") || el.title || "").slice(0, 30), ratio: +r.toFixed(2), color: getComputedStyle(el).color, backdrop: "rgb(" + bd.color.slice(0, 3).map(Math.round).join(",") + ")", opacity: +effOpacity(el).toFixed(2), svgStroke: ss ? ss.stroke : null, svgFill: ss ? ss.fill : null, box: Math.round(el.getBoundingClientRect().width) + "x" + Math.round(el.getBoundingClientRect().height) }); } }
  result.nonTextContrast = { fields: fields.length, fieldsUnder3: fieldFails.length, fieldMin: fields.length ? +fieldMin.toFixed(2) : null, fieldExamples: fieldFails.slice(0, 6), iconOnlyButtons: iconOnly.length, iconsUnder3: iconFails.length, iconMin: iconOnly.length ? +iconMin.toFixed(2) : null, iconExamples: iconFails.slice(0, 6) };

  // LABEL IN NAME
  const lin = [];
  // controls only (WCAG 2.5.3 is about the label of a user interface component: a landmark's aria-label on a nav or a section is not one; the first run counted those too)
  for (const el of document.querySelectorAll("button[aria-label], a[aria-label], summary[aria-label], [role=button][aria-label], [role=tab][aria-label], input[aria-label], select[aria-label], textarea[aria-label]")) {
    if (!vis(el)) continue; const visible = (el.innerText || "").replace(/\s+/g, " ").trim().toLowerCase(); if (!visible || !/[a-z0-9]/.test(visible)) continue;
    const label = el.getAttribute("aria-label").replace(/\s+/g, " ").trim().toLowerCase();
    if (!label.includes(visible)) lin.push({ el: hint(el), ariaLabel: el.getAttribute("aria-label").slice(0, 40), visibleText: visible.slice(0, 40) });
  }
  result.labelInName = { failing: lin.length, examples: lin.slice(0, 14) };

  // FOCUS
  // Corrections made after the first run (the first run reported them as defects and they were not): Chrome's default ring (outline-style: auto, computed width 1px) is drawn thicker and two-toned, so it is its own class "uaRing" and is not
  // judged by width; an indicator drawn on ::after or ::before (the resize bars) is read from the pseudo-element; "wholly hidden" is the cited walk's test (a 5x5 grid over the control, none of the 25 points hits it), a control only partly
  // covered is counted separately; an outline's reach past the border box is offset + width (a negative offset keeps it inside).
  const focusables = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role=tab], [role=button], [role=separator][tabindex]')].filter((el) => vis(el) && !disabled(el) && !inDetailsClosed(el) && getComputedStyle(el).pointerEvents !== "none");
  const pseudoSig = (el, which) => { const s = getComputedStyle(el, which); return s.content === "none" || s.content === "normal" ? "" : [s.display, s.width, s.height, s.backgroundColor, s.opacity, s.boxShadow, s.borderTopWidth, s.borderTopColor, s.outlineStyle, s.outlineWidth].join(" "); };
  const sig = (el) => { const s = getComputedStyle(el); return { o: [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset].join(" "), shadow: s.boxShadow, border: [s.borderTopColor, s.borderTopWidth, s.borderTopStyle].join(" "), bg: s.backgroundColor, deco: s.textDecorationLine, color: s.color, after: pseudoSig(el, "::after"), before: pseudoSig(el, "::before") }; };
  const classes = { outline: 0, uaRing: 0, shadow: 0, pseudoElement: 0, changeOnly: 0, none: 0 }, thin = [], low = [], none = [], wholly = [], partly = [], clipped = [], changeOnlyList = [];
  const sample = focusables.slice(0, maxFocus);
  for (const el of sample) {
    el.blur(); const before = sig(el); el.focus({ preventScroll: false }); const after = sig(el);
    if (document.activeElement !== el) continue;
    const bd = backdrop(el.parentElement || el), s = getComputedStyle(el);
    const ow = parseFloat(s.outlineWidth) || 0, off = parseFloat(s.outlineOffset) || 0, outlineNow = s.outlineStyle !== "none" && ow > 0 && after.o !== before.o;
    const shadowChanged = after.shadow !== before.shadow && after.shadow !== "none";
    const pseudoChanged = after.after !== before.after || after.before !== before.before;
    let kind = "none", width = 0, colorStr = "";
    if (outlineNow && s.outlineStyle === "auto") { kind = "uaRing"; }
    else if (outlineNow) { kind = "outline"; width = ow; colorStr = s.outlineColor; }
    else if (shadowChanged) { kind = "shadow"; const m = /(rgba?\([^)]+\)|color\(srgb [^)]+\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px(?:\s+([\d.]+)px)?/.exec(after.shadow); if (m) { colorStr = m[1]; width = Math.max(Number(m[5] ?? 0), 0) || Number(m[4]) || 0; } }
    else if (pseudoChanged) { kind = "pseudoElement"; }
    else if (after.border !== before.border || after.bg !== before.bg || after.deco !== before.deco || after.color !== before.color) { kind = "changeOnly"; }
    classes[kind] += 1;
    const item = { el: hint(el), label: (el.getAttribute("aria-label") || el.textContent || el.title || el.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 28) };
    if (kind === "none") none.push(item);
    if (kind === "changeOnly") changeOnlyList.push(item);
    if (kind === "outline" || kind === "shadow") {
      if (width < 2) thin.push({ ...item, kind, width }); // information only: 2 px is the level AAA wording (2.4.13), not the AA line
      const c = parse(colorStr); if (c) { const rr = ratio(over(c, bd.color), bd.color); if (rr < 3) low.push({ ...item, kind, ratio: +rr.toFixed(2) }); }
    }
    el.scrollIntoView({ block: "center", inline: "center" });
    const r2 = el.getBoundingClientRect(); let hits = 0, samples = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const x = r2.left + (r2.width * (i + 0.5)) / 5, y = r2.top + (r2.height * (j + 0.5)) / 5; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      samples += 1; const top = document.elementFromPoint(x, y); if (top && (top === el || el.contains(top))) hits += 1;
    }
    if (samples > 0 && hits === 0) wholly.push({ ...item, coveredBy: hint(document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r2.left + r2.width / 2)), Math.min(innerHeight - 1, Math.max(0, r2.top + r2.height / 2))) ?? el) });
    else if (samples > 0 && hits < samples) partly.push({ ...item, visiblePoints: hits + " of " + samples });
    if (kind === "outline" || kind === "shadow") {
      const reach = Math.max(0, (kind === "outline" ? off : 0) + width);
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const as = getComputedStyle(a); if (!/(hidden|clip)/.test(as.overflowX + as.overflowY)) continue;
        const ar = a.getBoundingClientRect();
        const cutX = r2.left - reach < ar.left - 0.5 || r2.right + reach > ar.right + 0.5, cutY = r2.top - reach < ar.top - 0.5 || r2.bottom + reach > ar.bottom + 0.5;
        if ((cutX || cutY) && r2.left >= ar.left - 0.5 && r2.right <= ar.right + 0.5 && r2.top >= ar.top - 0.5 && r2.bottom <= ar.bottom + 0.5) { clipped.push({ ...item, by: hint(a), reach }); }
        break;
      }
    }
    el.blur();
  }
  result.focus = { focusable: focusables.length, sampled: sample.length, ...classes, indicatorUnder2pxInformationOnly: thin.length, indicatorUnder3to1: low.length, noIndicatorExamples: none.slice(0, 10), changeOnlyExamples: changeOnlyList.slice(0, 6), thinExamples: thin.slice(0, 6), lowExamples: low.slice(0, 6), whollyHiddenWhenFocused: wholly.length, whollyHiddenExamples: wholly.slice(0, 6), partlyCoveredWhenFocused: partly.length, partlyExamples: partly.slice(0, 6), outlineCutByClippingAncestor: clipped.length, clippedExamples: clipped.slice(0, 6) };

  // COLOUR ALONE
  // A group is the visible children of one parent of the same tag, at least one of which carries an aria state (aria-pressed, aria-selected, aria-current, aria-checked); a child without the attribute counts as state "none".
  const STATES = ["aria-pressed", "aria-selected", "aria-current", "aria-checked"];
  const groups = new Map(), seenGroups = new Set(); // (the first run keyed this map by a string made from the parent element, so every group collapsed into one: fixed)
  for (const el of document.querySelectorAll("[aria-pressed], [aria-selected], [aria-current], [aria-checked]")) {
    if (!vis(el)) continue; const p = el.parentElement; if (!p) continue;
    const marker = el.tagName; const perParent = groups.get(p) ?? new Map(); groups.set(p, perParent);
    if (perParent.has(marker)) continue;
    perParent.set(marker, [...p.children].filter((c) => c.tagName === el.tagName && vis(c)));
  }
  const groupList = [...groups.values()].flatMap((m) => [...m.values()]);
  void seenGroups;
  const alone = [];
  const stateOf = (el) => STATES.map((a) => (el.hasAttribute(a) && el.getAttribute(a) !== "false" ? a + "=" + el.getAttribute(a) : "")).join("");
  const nonColor = (el) => { const s = getComputedStyle(el), a = getComputedStyle(el, "::after"), b = getComputedStyle(el, "::before"); return [s.fontWeight, s.fontStyle, s.textDecorationLine, s.borderTopWidth, s.borderTopStyle, s.borderBottomWidth, s.borderBottomStyle, s.outlineStyle, s.outlineWidth, s.transform, !!el.querySelector("svg"), (el.textContent || "").trim().replace(/\s+/g, " "), a.content, a.height, a.width, a.display, b.content, b.height, b.width, b.display].join("|"); };
  const colorish = (el) => { const s = getComputedStyle(el), a = getComputedStyle(el, "::after"); return [s.color, s.backgroundColor, s.borderTopColor, s.borderBottomColor, s.boxShadow, a.backgroundColor].join("|"); };
  for (const els of groupList) {
    if (els.length < 2) continue; const states = new Set(els.map(stateOf)); if (states.size < 2) continue;
    const sets = new Map(); for (const el of els) { const k = stateOf(el); if (!sets.has(k)) sets.set(k, el); }
    const reps = [...sets.values()]; const diffNon = reps.some((a, i) => reps.some((b, j) => j > i && nonColor(a) !== nonColor(b)));
    const diffColor = reps.some((a, i) => reps.some((b, j) => j > i && colorish(a) !== colorish(b)));
    alone.push({ group: hint(els[0].parentElement), states: [...states].map((x) => x || "none"), items: els.map((e) => (e.textContent || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 16)).slice(0, 6), differsInColourOnly: diffColor && !diffNon, differsInOtherWays: diffNon, noVisibleDifference: !diffColor && !diffNon });
  }
  result.stateGroups = { groups: alone.length, colourOnly: alone.filter((g) => g.differsInColourOnly).length, noVisibleDifference: alone.filter((g) => g.noVisibleDifference).length, examples: alone.filter((g) => g.differsInColourOnly || g.noVisibleDifference).slice(0, 8), all: alone.map((g) => ({ group: g.group, states: g.states, items: g.items, kind: g.differsInColourOnly ? "colour only" : g.noVisibleDifference ? "no difference" : "other cues too" })).slice(0, 14) };

  // STRUCTURE
  const heads = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6, [role=heading]")].filter(vis).map((h) => ({ level: Number(h.tagName[1]) || Number(h.getAttribute("aria-level")) || 2, text: (h.textContent || "").trim().replace(/\s+/g, " ").slice(0, 36) }));
  let skipped = 0; for (let i = 1; i < heads.length; i++) if (heads[i].level - heads[i - 1].level > 1) skipped += 1;
  const lm = (sel) => [...document.querySelectorAll(sel)].filter(vis);
  result.structure = {
    lang: document.documentElement.getAttribute("lang"), title: document.title,
    skipLinks: [...document.querySelectorAll('a[href^="#"]:not([href="#"])')].slice(0, 3).map((a) => (a.textContent || "").trim().slice(0, 30)),
    bannerLandmarks: [...document.querySelectorAll("body > header, [role=banner]")].filter(vis).length,
    main: lm("main, [role=main]").length, nav: lm("nav, [role=navigation]").map((n) => n.getAttribute("aria-label") || ""), banner: lm("header, [role=banner]").length, aside: lm("aside, [role=complementary]").map((n) => n.getAttribute("aria-label") || ""),
    headings: heads.length, h1: heads.filter((h) => h.level === 1).length, skippedLevels: skipped, headingOutline: heads.slice(0, 14),
    dialogs: lm("[role=dialog], dialog[open], [aria-modal=true]").map((d) => ({ name: d.getAttribute("aria-label") || d.getAttribute("aria-labelledby") || "", modal: d.getAttribute("aria-modal") })),
    liveRegions: lm("[aria-live], [role=status], [role=alert]").length,
  };
  return result;
};

// ---- in Node: the accessibility tree -------------------------------------------------------------------------------------------------------------------------------------------------
const INTERACTIVE = new Set(["button", "link", "textbox", "searchbox", "combobox", "checkbox", "radio", "tab", "switch", "slider", "spinbutton", "menuitem", "menuitemcheckbox", "menuitemradio", "option", "listbox", "treeitem", "separator"]);
async function axNames(cdp) {
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const interactive = nodes.filter((n) => !n.ignored && n.role && INTERACTIVE.has(n.role.value) && n.backendDOMNodeId && !(n.role.value === "separator" && !(n.properties || []).some((p) => p.name === "focusable" && p.value.value)));
  const describe = async (n) => {
    try {
      const { object } = await cdp.send("DOM.resolveNode", { backendNodeId: n.backendDOMNodeId });
      const { result } = await cdp.send("Runtime.callFunctionOn", { objectId: object.objectId, returnByValue: true, functionDeclaration: "function(){const r=this.getBoundingClientRect(), s=getComputedStyle(this); return {tag:this.tagName.toLowerCase(), cls:String(this.className||'').slice(0,40), text:(this.textContent||'').trim().replace(/\\s+/g,' ').slice(0,24), w:Math.round(r.width), h:Math.round(r.height), shown:r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'}}" });
      return result.value;
    } catch { return null; }
  };
  const named = [];
  for (const n of interactive) named.push({ role: n.role.value, name: (n.name?.value ?? "").trim(), node: n });
  const empty = named.filter((x) => !x.name), symbol = named.filter((x) => x.name && (x.name.length <= 1 || !/[\p{L}\p{N}]/u.test(x.name)));
  const counts = new Map(); for (const x of named) { const k = x.role + "|" + x.name; counts.set(k, (counts.get(k) ?? 0) + 1); }
  const repeated = [...counts.entries()].filter(([k, c]) => c >= 4 && !k.endsWith("|")).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, c]) => ({ role: k.split("|")[0], name: k.split("|").slice(1).join("|").slice(0, 40), count: c }));
  const emptyDesc = [], symbolDesc = [];
  for (const x of empty.slice(0, 40)) { const d = await describe(x.node); if (d?.shown) emptyDesc.push({ role: x.role, ...d }); }
  for (const x of symbol.slice(0, 40)) { const d = await describe(x.node); if (d?.shown) symbolDesc.push({ role: x.role, name: x.name, ...d }); }
  return { interactiveNodes: named.length, emptyName: emptyDesc.length, emptyExamples: emptyDesc.slice(0, 8), symbolOrOneCharName: symbolDesc.length, symbolExamples: symbolDesc.slice(0, 8), repeatedNames: repeated };
}

const out = { schema: "xray.u05.a11y-scan/v1", tag, baseUrl, startedAt: new Date().toISOString(), runs: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, ...(forced ? { forcedColors: "active", colorScheme: "light" } : {}) });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Accessibility.enable"); await cdp.send("DOM.enable"); await cdp.send("Runtime.enable");
  await openSyntheticDrawing(page, "u05-a11y.svg", SVG);
  const run = { viewport: vp.name, screens: [] };
  for (const path of SEQ) {
    for (const label of path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(600); }
    await page.waitForTimeout(500);
    await page.keyboard.press("Tab"); // keyboard modality, so programmatic focus() shows :focus-visible as a Tab stop would
    const screen = { path: path.join(" > ") };
    if (!forced) { try { screen.names = await axNames(cdp); } catch (e) { screen.names = { error: String(e.message).split("\n")[0] }; } }
    try { Object.assign(screen, await page.evaluate(PAGE_SCAN, forced ? 0 : 140)); } catch (e) { screen.error = String(e.message).split("\n")[0]; }
    if (forced) for (const k of ["textContrast", "nonTextContrast", "labelInName", "focus"]) delete screen[k]; // forced colors replaces the page colours: only the state groups and the structure are meaningful in this mode
    run.screens.push(screen);
    const t = screen.textContrast, f = screen.focus, n = screen.names, c = screen.nonTextContrast;
    console.log(`[${vp.name}] ${screen.path.padEnd(34)} names: ${n?.interactiveNodes ?? "?"} controls, ${n?.emptyName ?? "?"} empty, ${n?.symbolOrOneCharName ?? "?"} symbol; focus: ${f?.focusable ?? "?"} (${f?.sampled ?? "?"} sampled; ua ${f?.uaRing ?? "?"}, outline ${f?.outline ?? "?"}, shadow ${f?.shadow ?? "?"}, pseudo ${f?.pseudoElement ?? "?"}, changeOnly ${f?.changeOnly ?? "?"}) none ${f?.none ?? "?"}, low3:1 ${f?.indicatorUnder3to1 ?? "?"}, wholly hidden ${f?.whollyHiddenWhenFocused ?? "?"}, partly ${f?.partlyCoveredWhenFocused ?? "?"}, cut ${f?.outlineCutByClippingAncestor ?? "?"}; text: ${t?.failingDistinct ?? "?"} failing of ${t?.judged ?? "?"} (min ${t?.minRatio ?? "?"}); fields<3: ${c?.fieldsUnder3 ?? "?"}, icons<3: ${c?.iconsUnder3 ?? "?"}; colour-only groups ${screen.stateGroups?.colourOnly ?? "?"}`);
    if (path[0] === "Settings") { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  }
  out.runs.push(run);
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `a11y-scan-${tag}.json`), asciiJson(out) + String.fromCharCode(10));
console.log("a11y scan written: a11y-scan-" + tag + ".json");
