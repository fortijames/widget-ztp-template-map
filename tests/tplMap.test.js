"use strict";
// Unit tests for the pure model (widget/widgetAssets/js/tplMap.js).
const tm = require("../widget/widgetAssets/js/tplMap.js");

const A = (u) => "/api/3/ztpf_automation_actions/" + u;
const T = (u) => "/api/3/ztpf_templates/" + u;
const S = (u) => "/api/3/ztpf_metadata_sources/" + u;
const P = (u) => "/api/3/ztpf_automation_profiles/" + u;

function raw() {
  return {
    sources: [
      { "@id": S("s1"), name: "Interfaces", datakey: "ints", script: "step_data: {}", ztpfTemplates: [{ "@id": T("t1") }], ztpfAutomationActions: [{ "@id": A("a1") }] },
      { "@id": S("s2"), name: "Unused source", datakey: "x" },
    ],
    templates: [
      { "@id": T("t1"), name: "Loopback", script: "{{ data.ints }}", exampleJinjaVars: { data: { ints: [] } }, exampleOutputText: "<p></p>",
        ztpfMetadataSources: [{ "@id": S("s1") }], ztpfAutomationActions: [{ "@id": A("a2") }] },
    ],
    actions: [
      { "@id": A("a1"), name: "Get ints", category: { itemValue: "ZTPF" }, type: { itemValue: "Collect Artifacts" }, script: "go",
        ztpfMetadataSources: [{ "@id": S("s1") }] },
      { "@id": A("a2"), name: "Make loopback", script: "x", ztpfTemplates: { "@id": T("t1") } },
      { "@id": A("a3"), name: "Lonely action" },
    ],
    profiles: [{ "@id": P("p1"), name: "Single loopback", description: "d" }, { "@id": P("p2"), name: "Other" }],
    profileSteps: [
      { ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } },
      { ztpfAutomationActions: { "@id": A("a2") }, ztpfAutomationProfiles: { "@id": P("p1") } },
      { ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p2") } },
      { ztpfAutomationActions: null, ztpfAutomationProfiles: { "@id": P("p2") } }, // routing step, no action
    ],
    usage: [
      { action: "a1", n: 10, first: "2026-08-26 19:47:51", last: "2026-09-25 15:19:59" },
      { action: "a2", n: 5, first: "2026-09-01 00:00:00", last: "2026-10-01 00:00:00" },
      { action: "gone", n: 99, first: null, last: null },
    ],
  };
}

describe("tplMap.build", () => {
  const m = tm.build(raw());

  test("one node per record, in kind order", () => {
    expect(m.order.source).toHaveLength(2);
    expect(m.order.template).toHaveLength(1);
    expect(m.order.action).toHaveLength(3);
    expect(m.order.profile).toHaveLength(2);
  });

  test("edges come from relations on either side, de-duplicated", () => {
    // s1-t1 is declared on BOTH records; s1-a1 on both too.
    const names = m.edges.map((e) => [m.nodes[e.a].name, m.nodes[e.b].name].sort().join("|")).sort();
    expect(names).toEqual([
      "Get ints|Interfaces",
      "Get ints|Single loopback",
      "Get ints|Other",
      "Interfaces|Loopback",
      "Loopback|Make loopback",
      "Make loopback|Single loopback",
    ].map((s) => s.split("|").sort().join("|")).sort());
  });

  test("a profile step with no action adds no edge", () => {
    expect(m.adj[P("p2")].map((id) => m.nodes[id].name)).toEqual(["Get ints"]);
  });

  test("a single-object relation (action.ztpfTemplates) links like an array", () => {
    expect(m.adj[A("a2")]).toContain(T("t1"));
  });

  test("action usage: count, first and last as epoch seconds", () => {
    const u = m.nodes[A("a1")].uses;
    expect(u.count).toBe(10);
    expect(u.first).toBe(Date.parse("2026-08-26T19:47:51Z") / 1000);
    expect(u.last).toBe(Date.parse("2026-09-25T15:19:59Z") / 1000);
  });

  test("usage rows for an unknown action are ignored", () => {
    expect(Object.values(m.nodes).reduce((n, x) => n + (x.kind === "action" ? x.uses.count : 0), 0)).toBe(15);
  });

  test("template usage rolls up from its actions, first/last across them", () => {
    const u = m.nodes[T("t1")].uses;
    expect(u.count).toBe(5);
    expect(u.first).toBe(Date.parse("2026-09-01T00:00:00Z") / 1000);
    expect(u.last).toBe(Date.parse("2026-10-01T00:00:00Z") / 1000);
  });

  test("a data source counts actions reached directly AND through its templates, once each", () => {
    const u = m.nodes[S("s1")].uses;
    expect(u.count).toBe(15);                       // a1 directly, a2 via t1
    expect(u.first).toBe(Date.parse("2026-08-26T19:47:51Z") / 1000);
    expect(u.last).toBe(Date.parse("2026-10-01T00:00:00Z") / 1000);
    expect(m.nodes[S("s2")].uses).toEqual({ count: 0, first: null, last: null });
  });

  test("an action counts the profiles that carry it", () => {
    expect(m.nodes[A("a1")].profileCount).toBe(2);
    expect(m.nodes[A("a3")].profileCount).toBe(0);
  });

  test("important fields carry content and skip empties and the empty html stub", () => {
    const keys = m.nodes[T("t1")].fields.map((f) => f.key);
    expect(keys).toEqual(["script", "exampleJinjaVars"]);
    expect(m.nodes[T("t1")].fields[0].value).toBe("{{ data.ints }}");
    expect(m.nodes[T("t1")].fields[1].value).toContain('"ints"');
    expect(m.nodes[A("a1")].subtitle).toBe("ZTPF / Collect Artifacts");
    expect(m.nodes[S("s1")].subtitle).toBe("data.ints");
  });
});

describe("tplMap focus and filter", () => {
  const m = tm.build(raw());
  const names = (set) => Object.keys(set).map((id) => m.nodes[id].name).sort();

  test("focus keeps the record and what it directly relates to", () => {
    expect(names(tm.visibleIds(m, { focus: A("a1") }))).toEqual(["Get ints", "Interfaces", "Other", "Single loopback"]);
    // a template also reaches the profile that runs its action
    expect(names(tm.visibleIds(m, { focus: T("t1") }))).toEqual(["Interfaces", "Loopback", "Make loopback", "Single loopback"]);
  });

  test("a profile's focus reaches the templates and data sources of its actions", () => {
    // p1 runs a1 (source s1) and a2 (template t1): neither is linked to the profile directly
    expect(names(tm.visibleIds(m, { focus: P("p1") }))).toEqual(
      ["Get ints", "Interfaces", "Loopback", "Make loopback", "Single loopback"]);
    expect(names(tm.visibleIds(m, { focus: P("p2") }))).toEqual(["Get ints", "Interfaces", "Other"]);
  });

  test("a data source's focus reaches everything that uses it, to the profiles; an unused one shows alone", () => {
    expect(names(tm.visibleIds(m, { focus: S("s1") }))).toEqual(
      ["Get ints", "Interfaces", "Loopback", "Make loopback", "Other", "Single loopback"]);
    expect(names(tm.visibleIds(m, { focus: S("s2") }))).toEqual(["Unused source"]);   // nothing related
  });

  // A chain longer than one hop, and siblings that must NOT come along:
  //   profile P -> action A -> template TA -> source S, and S is also used by template TB (not in P's chain)
  const chain = () => tm.build({
    sources: [{ "@id": S("S"), name: "S", ztpfTemplates: [{ "@id": T("TA") }, { "@id": T("TB") }] }],
    templates: [
      { "@id": T("TA"), name: "TA", ztpfMetadataSources: [{ "@id": S("S") }], ztpfAutomationActions: [{ "@id": A("A") }] },
      { "@id": T("TB"), name: "TB", ztpfMetadataSources: [{ "@id": S("S") }], ztpfAutomationActions: [{ "@id": A("B") }] }],
    actions: [{ "@id": A("A"), name: "A" }, { "@id": A("B"), name: "B" }],
    profiles: [{ "@id": P("P"), name: "P" }, { "@id": P("Q"), name: "Q" }],
    profileSteps: [
      { ztpfAutomationActions: { "@id": A("A") }, ztpfAutomationProfiles: { "@id": P("P") } },
      { ztpfAutomationActions: { "@id": A("B") }, ztpfAutomationProfiles: { "@id": P("Q") } }],
  });
  const chainNames = (focus) => { const c = chain(); return Object.keys(tm.visibleIds(c, { focus })).map((id) => c.nodes[id].name).sort(); };

  test("focus follows the chain all the way: a profile reaches its action, template and the template's data source", () => {
    expect(chainNames(P("P"))).toEqual(["A", "P", "S", "TA"]);
  });

  test("...and does not fan out sideways: the other template sharing that source stays out", () => {
    expect(chainNames(P("P"))).not.toContain("TB");
    expect(chainNames(P("P"))).not.toContain("Q");
  });

  test("a data source reaches every template, action and profile that uses it, to the end", () => {
    expect(chainNames(S("S"))).toEqual(["A", "B", "P", "Q", "S", "TA", "TB"]);
  });

  test("a template reaches its data sources and, through its actions, its profiles; not its sibling templates", () => {
    expect(chainNames(T("TA"))).toEqual(["A", "P", "S", "TA"]);
  });

  test("an action's focus is unchanged: it already has sources, templates and profiles directly", () => {
    expect(names(tm.visibleIds(m, { focus: A("a1") }))).toEqual(["Get ints", "Interfaces", "Other", "Single loopback"]);
  });

  test("an unrelated record drops out of a focus", () => {
    expect(tm.visibleIds(m, { focus: T("t1") })[A("a3")]).toBeUndefined();
  });

  test("kind toggles hide a column", () => {
    const v = tm.visibleIds(m, { kinds: { profile: false } });
    expect(names(v)).not.toContain("Other");
    expect(names(v)).toContain("Get ints");
  });

  test("text filter matches name, subtitle and tag, case-insensitively", () => {
    expect(names(tm.visibleIds(m, { text: "LOOP" }))).toEqual(["Loopback", "Make loopback", "Single loopback"]);
    expect(names(tm.visibleIds(m, { text: "collect artifacts" }))).toEqual(["Get ints"]);
  });

  test("the focused record stays even when the text misses it", () => {
    const v = tm.visibleIds(m, { focus: A("a1"), text: "interfaces" });
    expect(names(v)).toEqual(["Get ints", "Interfaces"]);
  });
});

describe("tplMap.dropPlan", () => {
  const m = tm.build(raw());
  test("action onto profile runs add-step", () => {
    const p = tm.dropPlan(m, A("a3"), P("p1"));
    expect(p.op).toBe("addStep");
    expect(p.profile.name).toBe("Single loopback");
  });
  test("data source onto template or action links, when not already related", () => {
    expect(tm.dropPlan(m, S("s2"), T("t1")).op).toBe("link");
    expect(tm.dropPlan(m, S("s2"), A("a3")).op).toBe("link");
  });
  test("an existing relation is refused with a reason", () => {
    expect(tm.dropPlan(m, S("s1"), T("t1")).error).toMatch(/already related/);
  });
  test("every other pairing is refused", () => {
    expect(tm.dropPlan(m, P("p1"), A("a1")).error).toBeTruthy();
    expect(tm.dropPlan(m, T("t1"), A("a1")).error).toBeTruthy();
    expect(tm.dropPlan(m, S("s1"), P("p1")).error).toBeTruthy();
    expect(tm.dropPlan(m, A("a1"), A("a1")).error).toBeTruthy();
    expect(tm.dropPlan(m, "nope", A("a1")).error).toBeTruthy();
  });
});

describe("tplMap.formatTime", () => {
  test("never for empty", () => expect(tm.formatTime(null)).toBe("never"));
  test("a date for a value", () => expect(tm.formatTime(1790619478)).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/));
});

describe("tplMap.canDrag", () => {
  test("only data sources and actions can be picked up", () => {
    expect(tm.canDrag("source")).toBe(true);
    expect(tm.canDrag("action")).toBe(true);
    expect(tm.canDrag("template")).toBe(false);
    expect(tm.canDrag("profile")).toBe(false);
  });
});
