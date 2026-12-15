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

  test("several focus roots narrow the board to the union of their chains", () => {
    // union of a2's chain (Get ints chain, p2-side) and s2's (nothing related)
    expect(names(tm.visibleIds(m, { focus: [S("s2"), P("p2")] }))).toEqual(["Get ints", "Interfaces", "Other", "Unused source"]);
    // a single-element array behaves like a single id; an empty array shows everything
    expect(names(tm.visibleIds(m, { focus: [A("a1")] }))).toEqual(names(tm.visibleIds(m, { focus: A("a1") })));
    expect(Object.keys(tm.visibleIds(m, { focus: [] })).length).toBe(Object.keys(tm.visibleIds(m, {})).length);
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

  test("levels mode unions within a kind: two selected profiles keep both chains", () => {
    const c = chain();
    const want = Object.keys(tm.visibleIds(c, { focus: [P("P"), P("Q")] }));
    expect(Object.keys(tm.visibleIds(c, { focus: [P("P"), P("Q")], levels: true }))).toEqual(want);
  });

  test("levels mode intersects across kinds: a profile and an action of another profile share only what connects them", () => {
    const c = chain();
    const namesOf = (v) => Object.keys(v).map((id) => c.nodes[id].name).sort();
    expect(namesOf(tm.visibleIds(c, { focus: [P("P"), A("B")], levels: true }))).toEqual(["S"]);
  });

  test("levels mode: a profile then one of its actions keeps the profile and drops the action's other profiles", () => {
    // a1 is carried by BOTH profiles: the flat union shows both, the drill shows only the clicked one.
    expect(names(tm.visibleIds(m, { focus: [P("p1"), A("a1")] }))).toContain("Other");
    const drilled = names(tm.visibleIds(m, { focus: [P("p1"), A("a1")], levels: true }));
    expect(drilled).toEqual(["Get ints", "Interfaces", "Single loopback"]);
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

// ---- run history ------------------------------------------------------------------------------
const UTC = (t) => Date.parse(t.replace(" ", "T") + "Z") / 1000;
const run = (grp, dev, n, name, st, action, t) => ({ grp, dev, n, name, st, action, t });
function runModel(extraProfiles) {
  return tm.build({
    sources: [], templates: [],
    actions: [{ "@id": A("A1"), name: "Prerun action" }, { "@id": A("A2"), name: "Upgrade action" }],
    profiles: [{ "@id": P("P"), name: "Upgrade profile" }, { "@id": P("Q"), name: "Other profile" }].concat(extraProfiles || []),
    profileSteps: [
      { name: "Prerun", stepSequence: 1, ztpfAutomationActions: { "@id": A("A1") }, ztpfAutomationProfiles: { "@id": P("P") } },
      { name: "Upgrade", stepSequence: 2, ztpfAutomationActions: { "@id": A("A2") }, ztpfAutomationProfiles: { "@id": P("P") } },
      { name: "Other", stepSequence: 1, ztpfAutomationActions: { "@id": A("A1") }, ztpfAutomationProfiles: { "@id": P("Q") } },
    ].concat((extraProfiles || []).map((p2) => ({ name: "Other", stepSequence: 1, ztpfAutomationActions: { "@id": A("A1") }, ztpfAutomationProfiles: { "@id": p2["@id"] } }))),
    runs: [
      run("g1", "d1", 1, "Prerun", "Complete", "A1", "2026-01-02 00:00:00"),
      run("g1", "d1", 2, "Upgrade", "Fail", "A2", "2026-01-02 00:10:00"),
      run("g2", "d2", 1, "Prerun", "Complete", "A1", "2026-01-03 00:00:00"),
      run("g2", "d2", 2, "Upgrade", "Complete", "A2", "2026-01-03 00:10:00"),
      run("g3", "d1", 1, "Odd step", "Complete", "A1", "2026-01-04 00:00:00"),
      run("g4", "d3", 1, "Other", "Complete", "A1", "2026-01-05 00:00:00"),
    ],
  });
}

describe("tplMap run history", () => {
  test("an action's runs are exact: one per device and run group, newest first", () => {
    const a = runModel().nodes[A("A1")].runs;
    expect(a.runCount).toBe(4);                       // g1d1, g2d2, g3d1, g4d3
    expect(a.deviceCount).toBe(3);                    // d1, d2, d3
    expect(a.list.map((r) => r.group)).toEqual(["g4", "g3", "g2", "g1"]);
    expect(a.last).toBe(UTC("2026-01-05 00:00:00"));
    expect(a.first).toBe(UTC("2026-01-02 00:00:00"));
  });

  test("a profile gets the runs whose step names, in order, equal its own", () => {
    const m = runModel();
    const p = m.nodes[P("P")].runs;
    expect(p.runCount).toBe(2);
    expect(p.deviceCount).toBe(2);
    expect(p.list.map((r) => r.device)).toEqual(["d2", "d1"]);       // newest first
    expect(m.nodes[P("Q")].runs.list.map((r) => r.device)).toEqual(["d3"]);
  });

  test("a run's status is the worst of its steps; its time is the latest step", () => {
    const [newer, older] = runModel().nodes[P("P")].runs.list;
    expect(newer.status).toBe("Complete");
    expect(newer.time).toBe(UTC("2026-01-03 00:10:00"));
    expect(older.status).toBe("Fail");                                // Complete + Fail -> Fail
    expect(older.time).toBe(UTC("2026-01-02 00:10:00"));
  });

  test("a run that matches no profile is attributed to none, and the totals say so", () => {
    const m = runModel();
    expect(m.runTotals).toEqual({ runs: 4, attributed: 3, probable: 0 });          // g3d1 ("Odd step") matches nobody
  });

  test("a run that fits two profiles is attributed to neither: missing beats wrong", () => {
    const m = runModel([{ "@id": P("R"), name: "Twin of Other" }]);   // R has the same step list as Q
    expect(m.nodes[P("Q")].runs.runCount).toBe(0);
    expect(m.nodes[P("R")].runs.runCount).toBe(0);
    expect(m.nodes[P("P")].runs.runCount).toBe(2);                    // P is unaffected
  });

  test("nothing to report is an empty history, not an error", () => {
    const m = tm.build({ profiles: [{ "@id": P("P"), name: "P" }] });
    expect(m.nodes[P("P")].runs).toEqual({ list: [], runCount: 0, deviceCount: 0, probableCount: 0, last: null, first: null });
  });
});

// ---- recent changes (audit log) ---------------------------------------------------------------
describe("tplMap.historyItems", () => {
  const m = tm.build(Object.assign(raw(), {
    profileSteps: raw().profileSteps.concat([{ "@id": "/api/3/ztpf_automation_profile_steps/live", name: "X", stepSequence: 9,
      ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } }]),
  }));
  const link = (id, op, src, tgt, tkind, ms, extra) => Object.assign({
    id, operation: op, entityType: "ztpf_metadata_sources", entityUuid: src, displayName: "src " + src, user: "CS Admin",
    transactionDate: ms, linkEntityDetails: { iri: tgt, type: tkind, displayName: "tgt" },
  }, extra);
  const TPL = "ztpf_templates", ACT = "ztpf_automation_actions";

  test("a link that still exists can be undone by unlinking; a removed one by linking again", () => {
    const items = tm.historyItems(m, [
      link(1, "Link", "s1", T("t1"), TPL, 2000000),       // s1-t1 is linked in the model
      link(2, "Unlink", "s2", T("t1"), TPL, 1000000),     // s2-t1 is not
    ]);
    expect(items.map((i) => [i.op, i.undo])).toEqual([["Link", "unlink"], ["Unlink", "relink"]]);
  });

  test("an event whose result no longer holds cannot be undone, and says why", () => {
    const [it] = tm.historyItems(m, [link(1, "Link", "s2", T("t1"), TPL, 1000000)]);   // linked then, not now
    expect(it.undo).toBe(null);
    expect(it.note).toBe("Changed since");
  });

  test("only the newest event for a pair is undoable; older ones are marked superseded", () => {
    const items = tm.historyItems(m, [
      link(1, "Link", "s1", T("t1"), TPL, 1000000),
      link(2, "Unlink", "s1", T("t1"), TPL, 2000000),     // newest; but the pair is linked in the model
    ]);
    expect(items.map((i) => i.note)).toEqual(["Changed since", "Changed again since"]);
    expect(items.every((i) => i.undo === null)).toBe(true);
  });

  test("a deleted record is reported, not offered for undo", () => {
    const [it] = tm.historyItems(m, [link(1, "Link", "s1", T("gone"), TPL, 1000000)]);
    expect(it.undo).toBe(null);
    expect(it.note).toBe("A record was deleted");
  });

  test("the audit log's second copy of each change (the other side) and unrelated records are dropped", () => {
    const items = tm.historyItems(m, [
      link(1, "Link", "s1", A("a1"), ACT, 1000000),
      { id: 2, operation: "Link", entityType: "ztpf_templates", entityUuid: "t1", displayName: "t",
        transactionDate: 1000000, linkEntityDetails: { iri: S("s1"), type: "ztpf_metadata_sources", displayName: "s" } },
      { id: 3, operation: "Link", entityType: "ztpf_metadata_sources", entityUuid: "s1", transactionDate: 1000000,
        linkEntityDetails: { iri: "/api/3/ztpf_devices/x", type: "ztpf_devices", displayName: "d" } },
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].target.kind).toBe("action");
  });

  test("a created profile step can be undone by deleting it, while it exists", () => {
    const row = (id, iri) => ({ id, operation: "Create", entityType: "ztpf_automation_profile_steps", entityUuid: iri.split("/").pop(),
      user: "CS Admin", transactionDate: 5000000,
      data: { "@id": iri, Name: "Upgrade", "Step Number": 3, "Automation Action": "Act", "Automation Profile": "Prof" } });
    const [live] = tm.historyItems(m, [row(1, "/api/3/ztpf_automation_profile_steps/live")]);
    expect(live.undo).toBe("delete");
    expect(live.step).toEqual({ id: "/api/3/ztpf_automation_profile_steps/live", name: "Upgrade", number: 3, action: "Act", profile: "Prof" });
    const [gone] = tm.historyItems(m, [row(2, "/api/3/ztpf_automation_profile_steps/removed")]);
    expect(gone.undo).toBe(null);
    expect(gone.note).toBe("Step no longer exists");
  });

  test("newest first, and capped", () => {
    const rows = [1, 2, 3, 4].map((i) => link(i, "Link", "s1", T("t1"), TPL, i * 1000000));
    expect(tm.historyItems(m, rows).map((i) => i.key)).toEqual([4, 3, 2, 1]);
    expect(tm.historyItems(m, rows, 2)).toHaveLength(2);
  });
});

// ---- card figures ------------------------------------------------------------------------------
describe("tplMap card figures", () => {
  test("rel counts the records of each kind a card connects to", () => {
    const m = runModel();
    expect(m.nodes[P("P")].rel).toEqual({ source: 0, template: 0, action: 2, profile: 0 });
    expect(m.nodes[A("A1")].rel.profile).toBe(2);                     // A1 is in profiles P and Q
  });

  test("share is busyness next to the busiest record of the same kind", () => {
    const m = runModel();
    expect(m.nodes[P("P")].weight).toBe(2);                           // profile weight = its runs
    expect(m.nodes[P("P")].share).toBe(1);                            // P is the busiest profile
    expect(m.nodes[P("Q")].share).toBe(0.5);                          // 1 run vs 2
    const u = tm.build({ actions: [{ "@id": A("A1"), name: "Busy" }, { "@id": A("A2"), name: "Quiet" }, { "@id": A("A3"), name: "Idle" }],
      usage: [{ action: "A1", n: 8, first: "2026-01-01 00:00:00", last: "2026-02-01 00:00:00" }, { action: "A2", n: 2, first: "2026-01-01 00:00:00", last: "2026-02-01 00:00:00" }] });
    expect(u.nodes[A("A1")].share).toBe(1);                           // an action's weight is its device steps
    expect(u.nodes[A("A2")].share).toBe(0.25);
    expect(u.nodes[A("A3")].share).toBe(0);
  });

  test("a column with no activity has share 0, never NaN", () => {
    const m = tm.build({ profiles: [{ "@id": P("P"), name: "P" }] });
    expect(m.nodes[P("P")].share).toBe(0);
  });

  test("strip is the last runs, oldest to newest, capped", () => {
    const m = runModel();
    expect(m.nodes[P("P")].strip.map((r) => r.device)).toEqual(["d1", "d2"]);
    expect(m.nodes[P("P")].strip.map((r) => r.status)).toEqual(["Fail", "Complete"]);
    const many = Array.from({ length: 20 }, (_, i) => run("g" + i, "d" + i, 1, "Prerun", "Complete", "A1", "2026-02-" + String(i + 1).padStart(2, "0") + " 00:00:00"));
    const big = tm.build({ actions: [{ "@id": A("A1"), name: "Prerun action" }], runs: many });
    expect(big.nodes[A("A1")].strip).toHaveLength(14);
    expect(big.nodes[A("A1")].strip[13].device).toBe("d19");          // newest last
  });

  test("ago and freshness", () => {
    const now = Date.UTC(2026, 11, 1);
    const day = (n) => now / 1000 - n * 86400;
    expect(tm.ago(null, now)).toBe("never used");
    expect(tm.ago(day(0.2), now)).toBe("today");
    expect(tm.ago(day(1.5), now)).toBe("yesterday");
    expect(tm.ago(day(12), now)).toBe("12 days ago");
    expect(tm.ago(day(150), now)).toBe("5 months ago");
    expect(tm.ago(day(900), now)).toBe("2 years ago");
    expect([null, day(3), day(60), day(300)].map((s) => tm.freshness(s, now))).toEqual(["none", "fresh", "warm", "cold"]);
  });
});

// ---- looser profile attribution ---------------------------------------------------------------
describe("tplMap probable attribution", () => {
  const steps = (pid, names) => names.map((n, i) => ({ name: n, stepSequence: i + 1, ztpfAutomationActions: { "@id": A("A1") }, ztpfAutomationProfiles: { "@id": P(pid) } }));
  const runOf = (grp, dev, names) => names.map((nm, i) => run(grp, dev, i + 1, nm, "Complete", "A1", "2026-03-0" + (i + 1) + " 00:00:00"));
  const build = (profiles, runs) => tm.build({
    actions: [{ "@id": A("A1"), name: "Act" }],
    profiles: Object.keys(profiles).map((k) => ({ "@id": P(k), name: "Profile " + k })),
    profileSteps: [].concat(...Object.keys(profiles).map((k) => steps(k, profiles[k]))),
    runs: [].concat(...runs),
  });

  test("a run with an extra trailing step (the profile lost it since) is attributed as probable", () => {
    const m = build({ X: ["Pre", "Create", "Install", "Post"] }, [runOf("g1", "d1", ["Pre", "Create", "Install", "Post", "Diff"])]);
    const r = m.nodes[P("X")].runs;
    expect(r.runCount).toBe(1);
    expect(r.probableCount).toBe(1);
    expect(r.list[0].probable).toBe(true);
    expect(m.runTotals).toEqual({ runs: 1, attributed: 1, probable: 1 });
  });

  test("a run that is only the start of a profile (stopped early) is probable too", () => {
    const m = build({ X: ["Pre", "Create", "Install", "Post"] }, [runOf("g1", "d1", ["Pre", "Create"])]);
    expect(m.nodes[P("X")].runs.list[0].probable).toBe(true);
  });

  test("an exact match is not probable, and the looser rule never runs for it", () => {
    const m = build({ X: ["Pre", "Create"] }, [runOf("g1", "d1", ["Pre", "Create"])]);
    expect(m.nodes[P("X")].runs.list[0].probable).toBeUndefined();
    expect(m.nodes[P("X")].runs.probableCount).toBe(0);
  });

  test("one shared first step is not enough: at least two steps must agree", () => {
    const m = build({ X: ["Pre", "Create", "Install"] }, [runOf("g1", "d1", ["Pre", "Something else"])]);
    expect(m.nodes[P("X")].runs.runCount).toBe(0);
  });

  test("when several profiles fit equally well the run stays unattributed", () => {
    const m = build({ X: ["Pre", "Create", "A"], Y: ["Pre", "Create", "B"] }, [runOf("g1", "d1", ["Pre", "Create", "C", "D"])]);
    expect(m.nodes[P("X")].runs.runCount + m.nodes[P("Y")].runs.runCount).toBe(0);
  });

  test("the closest fit wins when it is strictly closer than the others", () => {
    const m = build({ X: ["Pre", "Create"], Y: ["Pre", "Create", "Install"] }, [runOf("g1", "d1", ["Pre", "Create", "Install", "Extra"])]);
    expect(m.nodes[P("Y")].runs.runCount).toBe(1);
    expect(m.nodes[P("X")].runs.runCount).toBe(0);
  });

  test("a profile with no attributed runs still reports how often its actions ran", () => {
    const m = build({ X: ["Pre", "Create"] }, [runOf("g1", "d1", ["Zzz", "Yyy"]), runOf("g2", "d2", ["Zzz", "Yyy"])]);
    expect(m.nodes[P("X")].runs.runCount).toBe(0);
    expect(m.nodes[P("X")].actionRuns).toEqual({ runCount: 2, deviceCount: 2 });
  });
});

describe("tplMap trend, health and steps figures", () => {
  const W = 604800;
  const at = (sec) => new Date(sec * 1000).toISOString().replace("T", " ").slice(0, 19);
  const base = Date.UTC(2026, 5, 1) / 1000;
  const rr = (n, weeksBack, st) => run("g" + n, "d" + n, 1, "Step", st || "Complete", "A1", at(base - weeksBack * W));
  const build = (runs, profiles) => tm.build({ actions: [{ "@id": A("A1"), name: "Act" }], runs,
    profiles: profiles || [], profileSteps: [] });

  test("weekly counts bucket runs by week, ending at the newest run on the board", () => {
    const m = build([rr(1, 0), rr(2, 0), rr(3, 1), rr(4, 5), rr(5, 30)]);   // the 30-weeks-old run is outside 12 weeks
    const w = m.nodes[A("A1")].weekly;
    expect(w).toHaveLength(12);
    expect(w[11]).toBe(2);                    // newest week
    expect(w[10]).toBe(1);
    expect(w[6]).toBe(1);                     // 5 weeks back
    expect(w.reduce((a, b) => a + b, 0)).toBe(4);
    expect(m.nodes[A("A1")].weeklyPeak).toBe(2);
  });

  test("a node with no runs has a flat zero trend, not NaN", () => {
    const m = tm.build({ actions: [{ "@id": A("A1"), name: "Act" }] });
    expect(m.nodes[A("A1")].weekly.every((x) => x === 0)).toBe(true);
    expect(m.nodes[A("A1")].weeklyPeak).toBe(0);
  });

  test("fails counts failed runs among the strip", () => {
    const m = build([rr(1, 0, "Fail"), rr(2, 1), rr(3, 2, "Fail")]);
    expect(m.nodes[A("A1")].fails).toBe(2);
  });

  test("a profile lists its step names in order", () => {
    const m = tm.build({ profiles: [{ "@id": P("X"), name: "X" }],
      profileSteps: [{ name: "Second", stepSequence: 2, ztpfAutomationProfiles: { "@id": P("X") } }, { name: "First", stepSequence: 1, ztpfAutomationProfiles: { "@id": P("X") } }] });
    expect(m.nodes[P("X")].stepNames).toEqual(["First", "Second"]);
  });
});

describe("tplMap steps", () => {
  const STEP = "/api/3/ztpf_automation_profile_steps/ps1";
  const stepsRaw = () => ({
    templates: [],
    sources: [],
    actions: [{ "@id": A("a1"), name: "Act" }],
    profiles: [{ "@id": P("p1"), name: "Prof" }],
    profileSteps: [
      { "@id": STEP, name: "Confirm", stepSequence: 1, triggerKey: "ZTPF Validate", stepARGS: "",
        ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } },
      { "@id": "/api/3/ztpf_automation_profile_steps/ps2", name: "Routing step", stepSequence: 2,
        ztpfAutomationActions: null, ztpfAutomationProfiles: { "@id": P("p1") } },
    ],
    usage: [],
    runs: [],
  });
  const m = tm.build(stepsRaw());

  test("profile steps are registered as nodes, out of KINDS and out of every order array", () => {
    expect(tm.KINDS).toEqual(["source", "template", "action", "profile"]);
    expect(m.order.profile).toBeDefined();
    expect(m.order.step).toBeUndefined();
    expect(m.nodes[STEP]).toBeDefined();
    expect(m.nodes[STEP].kind).toBe("step");
    expect(m.nodes[STEP].sequence).toBe(1);
    expect(m.nodes[STEP].profileId).toBe(P("p1"));
    expect(m.nodes[STEP].actionId).toBe(A("a1"));
    expect(m.steps).toContain(STEP);
    expect(m.steps).toHaveLength(2);
  });

  test("a routing step with no action node still registers", () => {
    const r = m.nodes["/api/3/ztpf_automation_profile_steps/ps2"];
    expect(r).toBeDefined();
    expect(r.actionId).toBe(null);
  });

  test("a step's fields for the detail panel carry Step #, Name, Trigger and Args", () => {
    const fields = tm.fieldsFor("step", {
      "@id": STEP, stepSequence: 2, name: "Confirm", triggerKey: "ZTPF Validate",
      stepARGS: "--device {{ var }} --force",
      ztpfAutomationProfiles: { "@id": P("p1"), name: "Prof" },
      ztpfAutomationActions: { "@id": A("a1"), name: "Act" },
    });
    const byKey = {};
    fields.forEach((f) => { byKey[f.key] = f; });
    expect(byKey.stepSequence.value).toBe(2);
    expect(byKey.name.value).toBe("Confirm");
    expect(byKey.triggerKey.value).toBe("ZTPF Validate");
    expect(byKey.stepARGS.value).toContain("--device");
    expect(byKey.profile.value).toBe("Prof");
    expect(byKey.action.value).toBe("Act");
  });

  test("focusing a profile pulls its chain steps into the visible set", () => {
    const v = tm.visibleIds(m, { focus: P("p1") });
    expect(v[STEP]).toBe(true);
    expect(v["/api/3/ztpf_automation_profile_steps/ps2"]).toBe(true);
  });

  test("focusing an action pulls in the step that uses it and its profile", () => {
    const v = tm.visibleIds(m, { focus: A("a1") });
    expect(v[STEP]).toBe(true);
    expect(v[P("p1")]).toBe(true);
  });

  test("focusing the step itself keeps the step and its neighbours", () => {
    const v = tm.visibleIds(m, { focus: STEP });
    expect(v[STEP]).toBe(true);
    expect(v[A("a1")]).toBe(true);
    expect(v[P("p1")]).toBe(true);
  });

  test("with no filter every step is enumerated in the visible set", () => {
    const v = tm.visibleIds(m, {});
    expect(v[STEP]).toBe(true);
  });
});

describe("markdown rendering (safe subset)", () => {
  test("everything is escaped first, so source text can never inject markup", () => {
    expect(tm.md("<img src=x onerror=alert(1)>")).not.toContain("<img");
    expect(tm.md("<img src=x onerror=alert(1)>")).toContain("&lt;img");
    expect(tm.md('say "hi" & <b>no</b>')).toContain("&quot;hi&quot; &amp; &lt;b&gt;no&lt;/b&gt;");
    expect(tm.md("")).toBe("");
    expect(tm.md(null)).toBe("");
  });
  test("headings, paragraphs and rules", () => {
    expect(tm.md("# Title")).toContain("<h1>Title</h1>");
    expect(tm.md("### Script Details")).toContain("<h3>Script Details</h3>");
    expect(tm.md("a\n\nb")).toContain("<p>a</p><p>b</p>");
    expect(tm.md("a\nb")).toContain("<p>a<br/>b</p>");                 // soft break inside a paragraph
    expect(tm.md("---")).toContain("<hr/>");
  });
  test("bold, italics, inline code and links", () => {
    expect(tm.md("this is **bold** and _soft_")).toContain("<b>bold</b>");
    expect(tm.md("this is **bold** and _soft_")).toContain("<i>soft</i>");
    expect(tm.md("run `go()` now")).toContain("<code>go()</code>");
    expect(tm.md("see [runbook](https://x.example/rb) here"))
      .toContain('<a href="https://x.example/rb" target="_blank" rel="noopener">runbook</a>');
    expect(tm.md("**a *b* c**")).toContain("<b>a <i>b</i> c</b>");     // nested
    expect(tm.md("a * b alone")).toBe("<p>a * b alone</p>");           // a lone asterisk stays
  });
  test("lists, blockquotes and fenced code", () => {
    expect(tm.md("- one\n- two")).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(tm.md("1. one\n2. two")).toContain("<ol><li>one</li><li>two</li></ol>");
    expect(tm.md("- a\n\n1. b")).toContain("</ul><ol><li>b</li></ol>");   // the lists do not merge
    expect(tm.md("> careful")).toContain("<blockquote><p>careful</p></blockquote>");
    expect(tm.md("```\n<b>raw</b>\n```")).toContain("<pre><code>&lt;b&gt;raw&lt;/b&gt;</code></pre>");
    expect(tm.md("code and ```\nraw *stays*\n``` done"))
      .toContain("<p>code and </p><pre><code>raw *stays*</code></pre><p> done</p>");
  });
  test("the markdown fields are flagged: a profile's description, markdown outputs", () => {
    const f = (kind, rec) => tm.fieldsFor(kind, rec);
    expect(f("profile", { description: "# x" }).find((x) => x.key === "description").md).toBe(true);
    expect(f("template", { exampleOutputTextMarkdown: "x" }).find((x) => x.key === "exampleOutputTextMarkdown").md).toBe(true);
    expect(f("action", { outputTemplateMarkdown: "x" }).find((x) => x.key === "outputTemplateMarkdown").md).toBe(true);
    expect(f("profile", { description: "# x" }).find((x) => x.key === "description").long).toBe(true);
    expect(f("action", { script: "go" }).find((x) => x.key === "script").md).toBe(false);   // code stays plain
  });
});
