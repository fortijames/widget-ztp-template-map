"use strict";
// Widget consistency lint. FortiSOAR resolves a widget's controllers as
// `ztpTemplateMap<numericVersion>DevCtrl` (edit: `editZtpTemplateMap<numericVersion>DevCtrl`)
// and view.html loads its asset script from the versioned folder the installer unpacks.
// Every value of that family must agree with info.json's version -- a hand-bump that leaves
// one stale registers a controller the SOAR shell never asks for, and the tile renders raw
// mustaches. Run under `npm test`, before any deploy.
const fs = require("fs");
const path = require("path");

const WIDGET = path.join(__dirname, "..", "widget");
const read = (f) => fs.readFileSync(path.join(WIDGET, f), "utf8");
const info = JSON.parse(read("info.json"));
const numeric = info.version.split(".").map(Number).join("");   // 1.0.11 -> "1011"

describe("ztpTemplateMap widget consistency lint", () => {
  test("info.json parses and carries a dotted numeric version", () => {
    expect(info.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(info.name).toBe("ztpTemplateMap");
  });

  test("view.html loads tplMap.js from the versioned folder that exists on disk", () => {
    const html = read("view.html");
    const expected = `ztpTemplateMap-${info.version}/widgetAssets/js/tplMap.js`;
    expect(html).toContain(`<script src="${expected}"></script>`);
    expect(fs.existsSync(path.join(WIDGET, "widgetAssets", "js", "tplMap.js"))).toBe(true);
  });

  test("view controller registers ztpTemplateMap<num>DevCtrl everywhere", () => {
    const src = read("view.controller.js");
    const name = `ztpTemplateMap${numeric}DevCtrl`;
    expect(src).toContain(`.controller("${name}"`);
    expect(src).toContain(`function ${name}(`);
    expect(src).toContain(`${name}.$inject`);
  });

  test("edit controller registers editZtpTemplateMap<num>DevCtrl everywhere", () => {
    const src = read("edit.controller.js");
    const name = `editZtpTemplateMap${numeric}DevCtrl`;
    expect(src).toContain(`.controller("${name}"`);
    expect(src).toContain(`function ${name}(`);
    expect(src).toContain(`${name}.$inject`);
  });

  test("the VERSION constant in view.controller.js matches info.json", () => {
    const src = read("view.controller.js");
    expect(src).toContain(`VERSION = "${info.version}"`);
  });

  test("no stale versioned names anywhere under widget/", () => {
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
    const offenders = [];
    walk(WIDGET).forEach((file) => {
      if (file.endsWith("info.json")) return;   // release notes legitimately name old versions
      const text = fs.readFileSync(file, "utf8");
      const rel = path.relative(WIDGET, file);
      // any DevCtrl registration that is not the current numeric one
      (text.match(/[A-Za-z]*DevCtrl/g) || []).forEach((token) => {
        const m = token.match(/(?:ztpTemplateMap|editZtpTemplateMap)(\d+)DevCtrl/);
        if (m && m[1] !== numeric) offenders.push(`${rel}: ${token}`);
      });
      // any reference to a versioned widgetAssets folder other than the current one
      (text.match(/ztpTemplateMap-\d+\.\d+\.\d+\//g) || []).forEach((token) => {
        if (token !== `ztpTemplateMap-${info.version}/`) offenders.push(`${rel}: ${token}`);
      });
    });
    expect(offenders).toEqual([]);
  });

  test("every local script/link target in the templates exists on disk", () => {
    const missing = [];
    ["view.html", "edit.html"].forEach((f) => {
      const html = read(f);
      const refs = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
      refs.forEach((ref) => {
        if (/^(https?:|data:|\/)/.test(ref)) return;    // remote or absolute: not ours to check
        const rel = ref.replace(/^ztpTemplateMap-\d+\.\d+\.\d+\//, "");
        if (!fs.existsSync(path.join(WIDGET, rel))) missing.push(`${f}: ${ref}`);
      });
    });
    expect(missing).toEqual([]);
  });
});
