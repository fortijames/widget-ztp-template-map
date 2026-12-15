"use strict";
// Controller test: load, focus, and what a drop does to the box (mocked $http).
global.jasmine = global.jasmine || {};
require("angular");
require("angular-mocks");
angular.module("cybersponse", []); // eslint-disable-line no-undef
window.tplMap = require("../widget/widgetAssets/js/tplMap.js");
require("../widget/view.controller.js");

const ngModule = window.angular.mock.module;
const ngInject = window.angular.mock.inject;
const CTRL = "ztpTemplateMap1018DevCtrl";
const A = (u) => "/api/3/ztpf_automation_actions/" + u;
const S = (u) => "/api/3/ztpf_metadata_sources/" + u;
const T = (u) => "/api/3/ztpf_templates/" + u;
const P = (u) => "/api/3/ztpf_automation_profiles/" + u;

function boot(opts) {
  opts = opts || {};
  const out = {};
  ngModule("cybersponse", ($provide) => { $provide.value("config", {}); $provide.value("$state", {}); });
  ngInject(($rootScope, $controller, $httpBackend) => {
    out.$httpBackend = $httpBackend;
    const list = (re, members) => $httpBackend.whenPOST(re).respond({ "hydra:member": members });
    list(/\/api\/query\/ztpf_metadata_sources/, [
      { "@id": S("s1"), name: "Src", ztpfTemplates: [], ztpfAutomationActions: [] },
      { "@id": S("s2"), name: "Src2", ztpfTemplates: [], ztpfAutomationActions: [] }]);
    list(/\/api\/query\/ztpf_templates/, [
      { "@id": T("t1"), name: "Tpl", ztpfMetadataSources: [{ "@id": S("s2") }], ztpfAutomationActions: [] }]);
    list(/\/api\/query\/ztpf_automation_actions/, [
      { "@id": A("a1"), name: "Act", ztpfMetadataSources: [{ "@id": S("s1") }] }]);
    list(/\/api\/query\/ztpf_automation_profiles\?/, [
      { "@id": P("p1"), name: "Prof" }].concat(opts.p2 ? [{ "@id": P("p2"), name: "Prof2" }] : []));
    list(/\/api\/query\/ztpf_automation_profile_steps/, [
      { "@id": "/api/3/ztpf_automation_profile_steps/ps1", name: "Step", stepSequence: 1,
        ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } }]
      .concat(opts.walk ? [
        { "@id": "/api/3/ztpf_automation_profile_steps/ps1b", name: "Step B", stepSequence: 2,
          ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } },
        { "@id": "/api/3/ztpf_automation_profile_steps/ps1c", name: "Step C", stepSequence: 3,
          ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } }] : [])
      .concat(opts.p2 ? [{ "@id": "/api/3/ztpf_automation_profile_steps/ps2", name: "Step2", stepSequence: 1,
        ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p2") } }] : []));
    const isRuns = (body) => String(body).indexOf("ztpfRunGroups.name") >= 0 && String(body).indexOf('"aggregates"') >= 0;
    $httpBackend.whenPOST(/\/api\/query\/ztpf_device_automation_steps/, isRuns).respond({ "hydra:member": [
      { grp: "g1", dev: "dev1", n: 1, name: "Step", st: "Complete", action: "a1", t: "2026-02-01 00:00:00" }] });
    // the run expander's read: the run's device-step records (filtered query, no aggregates key)
    const isRunExpand = (body) => String(body).indexOf("ztpfRunGroups.name") >= 0 && String(body).indexOf('"aggregates"') < 0;
    $httpBackend.whenPOST(/\/api\/query\/ztpf_device_automation_steps/, isRunExpand).respond({ "hydra:member": [
      { "@id": "/api/3/ztpf_device_automation_steps/ds1", name: "Pre Config for SingleLo Interface", stepNumber: 1, status: { itemValue: "Complete" } },
      { "@id": "/api/3/ztpf_device_automation_steps/ds2", name: "Create Next SingleLo Interface #2 and some more words to make it long", stepNumber: 2, status: { itemValue: "Fail" } }]});
    if (opts.usageFails) $httpBackend.whenPOST(/\/api\/query\/ztpf_device_automation_steps/).respond(500, { message: "boom" });
    else list(/\/api\/query\/ztpf_device_automation_steps/, [
      { action: "a1", n: 3, first: "2026-01-01 00:00:00", last: "2026-02-01 00:00:00" }]);
    // the audit log, three calls: Link, Unlink, Create
    const audit = opts.audit || {};
    if (opts.auditFails) $httpBackend.whenPOST("/api/gateway/audit/activities").respond(500, { message: "audit down" });
    $httpBackend.whenPOST("/api/gateway/audit/activities", (b) => JSON.parse(b).operation === "Link").respond({ content: audit.link || [] });
    $httpBackend.whenPOST("/api/gateway/audit/activities", (b) => JSON.parse(b).operation === "Unlink").respond({ content: audit.unlink || [] });
    $httpBackend.whenPOST("/api/gateway/audit/activities", (b) => JSON.parse(b).operation === "Create").respond({ content: audit.create || [] });
    $httpBackend.whenDELETE(/\/api\/3\/ztpf_automation_profile_steps\//).respond({});
    // one full record, read when a box is opened
    $httpBackend.whenGET(T("t1")).respond({ "@id": T("t1"), name: "Tpl", script: "{{ data.x }}", exampleJinjaVars: { data: {} } });
    $httpBackend.whenGET(A("a1")).respond({ "@id": A("a1"), name: "Act", script: "go()" });
    $httpBackend.whenGET((u) => String(u).indexOf("/api/3/ztpf_automation_profile_steps/") >= 0).respond((m, url) => {
      const uuid = String(url).split("/").pop();
      return [200, { "@id": url, name: "S-" + uuid.slice(-3), stepSequence: 1, triggerKey: "dev.provision", stepARGS: { device: "dev1" } }];
    });
    out.$scope = $rootScope.$new();
    $controller(CTRL, { $scope: out.$scope, config: {} });
    out.vm = out.$scope.vm;
    if (!opts.noFlush) $httpBackend.flush();
  });
  return out;
}

describe("ztpTemplateMap view controller", () => {
  const COLS = "ztpTemplateMap.columns";
  beforeEach(() => window.localStorage.removeItem(COLS));
  afterEach(() => { delete window.__x; window.localStorage.removeItem(COLS); });

  test("columns run Profile, Action, Template, Data Source by default and can be moved", () => {
    const { vm } = boot();
    const kinds = () => vm.columns.map((c) => c.kind);
    vm.moveCol("source", -1);
    expect(kinds()).toEqual(["profile", "action", "source", "template"]);
    vm.moveCol("profile", -1);                                   // already first: nothing moves
    expect(kinds()).toEqual(["profile", "action", "source", "template"]);
    vm.dropCol("template", "profile");                           // a header dropped on another takes its place
    expect(kinds()).toEqual(["template", "profile", "action", "source"]);
    expect(vm.kindList.map((k) => k.kind)).toEqual(["template", "profile", "action", "source"]);   // the kind pills are the saved kinds
    expect(JSON.parse(window.localStorage.getItem(COLS))).toEqual(["template", "profile", "action", "source"]);
    expect(vm.colsMoved()).toBe(true);
    vm.resetCols();
    expect(kinds()).toEqual(["profile", "action", "template", "source"]);
  });

  test.each([
    ["a saved order is used", JSON.stringify(["source", "template", "action", "profile"]), ["source", "template", "action", "profile"]],
    ["a broken order falls back to the default", JSON.stringify(["source", "source", "x"]), ["profile", "action", "template", "source"]],
    ["garbage falls back to the default", "not json", ["profile", "action", "template", "source"]],
  ])("column order from storage: %s", (_, saved, want) => {
    window.localStorage.setItem(COLS, saved);
    expect(boot().vm.columns.map((c) => c.kind)).toEqual(want);
  });

  test("clicking a card focuses it without opening details; clicking it again shows everything", () => {
    const { vm } = boot();
    vm.cardClick(A("a1"));
    expect(vm.focus).toEqual([A("a1")]);
    expect(vm.selected).toBeFalsy();                             // details only from the Details button
    expect(vm.columns.map((c) => c.items.map((n) => n.name))).toEqual([["Prof"], ["Act"], [], ["Src"]]);
    vm.cardClick(A("a1"));
    expect(vm.focus).toEqual([]);
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);
  });

  test("turning a kind off removes its column from the layout; re-enabling puts it back in its saved place", () => {
    const { vm, $scope } = boot();
    vm.kinds.template = false;
    $scope.$digest();
    expect(vm.viewCols.map((c) => c.kind)).toEqual(["profile", "action", "source"]);
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);   // the saved order keeps the slot
    vm.kinds.template = true;
    $scope.$digest();
    expect(vm.viewCols.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);
    vm.kinds.source = false;
    vm.kinds.template = false;
    $scope.$digest();
    vm.toggleSteps(P("p1"));
    expect(vm.viewCols.map((c) => c.kind)).toEqual(["profile", "steps", "action"]);               // the pinned Steps column still lays out
  });

  test("the walkthrough steps one at a time, narrows the board to each step's chain, and wraps", () => {
    const { vm, $httpBackend } = boot({ walk: true });
    expect(vm.walkCount(P("p1"))).toBe(3);
    expect(vm.walkCount(P("p2"))).toBe(0);
    vm.walkStart(P("p2"));                                    // a profile without steps: nothing to walk
    expect(vm.walk).toBe(null);
    vm.walkStart(P("p1"));
    expect(vm.walk.idx).toBe(0);
    expect(vm.walkStep().id).toBe("/api/3/ztpf_automation_profile_steps/ps1");
    expect(vm.focus).toEqual([vm.walkStep().id]);             // the board narrows to the step's chain
    expect(vm.stepsFor).toBe(P("p1"));                        // the Steps column pins so the step box shows
    expect(vm.viewCols.map((c) => c.kind)).toContain("steps");
    expect(vm.columns.filter((c) => c.kind === "profile")[0].items.map((n) => n.id)).toEqual([P("p1")]);
    $httpBackend.flush();                                     // the step's own record: trigger key, arguments
    expect(vm.walkFields().map((f) => f.key)).toEqual(["triggerKey", "stepARGS"]);
    expect(vm.walkAction().id).toBe(A("a1"));
    vm.walkGo(1);
    expect(vm.walkStep().name).toBe("Step B");
    vm.walkGo(1);
    expect(vm.walkStep().name).toBe("Step C");
    vm.walkGo(1);                                             // past the end: wraps to the first step
    expect(vm.walk.idx).toBe(0);
    vm.walkGo(-1);                                            // back before the start: wraps to the last
    expect(vm.walk.idx).toBe(2);
    vm.walkTo(1);
    expect(vm.walkStep().name).toBe("Step B");
  });

  test("starting the walkthrough saves the board; Exit restores it unless the analyst clicked around", () => {
    const { vm } = boot({ walk: true });
    vm.focusOn([A("a1")]);                                    // some prior selection
    vm.walkStart(P("p1"));
    expect(vm.focus).toEqual([vm.walkStep().id]);
    vm.walkGo(1);
    vm.walkStop();                                            // untouched board: put it back
    expect(vm.focus).toEqual([A("a1")]);
    expect(vm.stepsFor).toBe(null);
    expect(vm.walk).toBe(null);
    vm.walkStart(P("p1"));
    vm.clearFocus();                                          // the analyst clicks around mid-walk...
    vm.walkStop();                                            // ...so the board stays as they left it
    expect(vm.focus).toEqual([]);
    expect(vm.walk).toBe(null);
    vm.walkStart(P("p1"));
    vm.closeDetail();                                         // closing the panel ends the walkthrough too
    expect(vm.walk).toBe(null);
    expect(vm.stepsFor).toBe(null);
    vm.walkStart(P("p1"));
    vm.select(T("t1"), {});                                   // so does opening another record's info box
    expect(vm.walk).toBe(null);
  });

  test("a run row expands into the steps that ran, each linking to its record", () => {
    const { vm, $httpBackend } = boot();
    const prof = vm.model.nodes[P("p1")];
    expect(vm.hasRuns(prof)).toBe(true);
    const run = prof.runs.list[0];
    expect(vm.runOpenOf(run)).toBe(false);
    vm.toggleRun(run);
    expect(vm.runState(run)).toBe("loading");
    $httpBackend.flush();
    expect(vm.runState(run)).toBe("ready");
    const steps = vm.runStepList(run);
    expect(steps.length).toBe(2);
    expect(vm.pick(steps[0].status)).toBe("Complete");        // a picklist field reads by its value
    expect(steps[0].stepNumber).toBe(1);
    vm.toggleRun(run);                                        // collapse...
    expect(vm.runOpenOf(run)).toBe(false);
    vm.toggleRun(run);                                        // ...and expand again: served from the cache
    expect(vm.runState(run)).toBe("ready");
    expect(vm.runStepList(run).length).toBe(2);
  });

  test("the anchored popover can be dragged by its header and keeps its spot until it closes", () => {
    const { vm } = boot();
    document.body.innerHTML = "<div class='tpm'><div class='tpm-panel'><div class='tpm-phead'><button></button></div></div></div>";
    try {
      const head = document.querySelector(".tpm-phead");
      vm.placement = "anchored";
      vm.selected = P("p1");
      const press = (target, x, y) => vm.pressPanel({ button: 0, clientX: x, clientY: y, target, currentTarget: head, preventDefault: () => {} });
      press(document.querySelector("button"), 10, 10);          // a press on the header's button is not a drag
      expect(vm.anchor).toBe(null);
      press(head, 100, 100);
      expect(vm.draggingPanel).toBe(false);                     // not yet moved: clicks pass normally
      document.dispatchEvent(new window.MouseEvent("mousemove", { clientX: 180, clientY: 60 }));
      document.dispatchEvent(new window.MouseEvent("mousemove", { clientX: 185, clientY: 62 }));
      expect(vm.panelMoved).toBe(true);
      expect(vm.draggingPanel).toBe(true);
      expect(vm.anchor.left).toBeGreaterThan(0);                // the panel followed the pointer
      expect(vm.anchor.top).toBe(0);                            // and stays inside the widget
      document.dispatchEvent(new window.MouseEvent("mouseup", {}));
      expect(vm.draggingPanel).toBe(true);                      // the drag's click has not fired yet
      vm.closeDetail();                                         // closing resets: the next open re-anchors
      expect(vm.panelMoved).toBe(false);
    } finally {
      document.body.innerHTML = "";
    }
  });

  test("Ctrl+click stages boxes; the board does not move until the modifier is released", () => {
    const { vm } = boot();
    vm.cardClick(A("a1"), { ctrlKey: true });
    expect(vm.focus).toEqual([]);                    // nothing applied yet
    expect(vm.staged).toEqual([A("a1")]);
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);   // board unchanged
    vm.cardClick(T("t1"), { ctrlKey: true });
    expect(vm.staged).toEqual([A("a1"), T("t1")]);
    expect(vm.focus).toEqual([]);
    window.document.dispatchEvent(new window.KeyboardEvent("keyup", { key: "Control" }));
    expect(vm.focus).toEqual([A("a1"), T("t1")]);
    expect(vm.ctrlHold).toBe(false);
  });

  test("Ctrl/Cmd staging follows the per-column model: same column unions, across columns they intersect", () => {
    const { vm } = boot({ p2: true });
    vm.cardClick(P("p1"), { ctrlKey: true });
    vm.cardClick(P("p2"), { ctrlKey: true });
    vm.applyStaged();                                  // two profiles: both chains (union within the column)
    expect(vm.columns.map((c) => c.items.map((n) => n.name))).toEqual([["Prof", "Prof2"], ["Act"], [], ["Src"]]);
    vm.clearFocus();
    vm.cardClick(A("a1"), { ctrlKey: true });
    vm.cardClick(T("t1"), { ctrlKey: true });
    vm.applyStaged();                                  // an action and an unrelated template: nothing shared
    expect(vm.columns.map((c) => c.items.length)).toEqual([0, 0, 0, 0]);
  });

  test("leaving the window while Ctrl is held applies the staged boxes (the keyup never arrives)", () => {
    const { vm } = boot();
    vm.cardClick(A("a1"), { ctrlKey: true });
    expect(vm.focus).toEqual([]);
    window.dispatchEvent(new window.Event("blur"));
    expect(vm.focus).toEqual([A("a1")]);
    expect(vm.ctrlHold).toBe(false);
  });

  test("Ctrl+clicking steps alongside a focused profile narrows the board to those steps", () => {
    const { vm } = boot({ p2: true });
    vm.cardClick(P("p1"));                             // the profile's chain
    vm.toggleSteps(P("p1"));
    vm.cardClick("/api/3/ztpf_automation_profile_steps/ps1", { ctrlKey: true });
    vm.cardClick("/api/3/ztpf_automation_profile_steps/ps2", { ctrlKey: true });
    expect(vm.ctrlHold).toBe(true);                    // nothing applied while the key is held
    window.document.dispatchEvent(new window.KeyboardEvent("keyup", { key: "Control" }));
    expect(vm.focus).toEqual([P("p1"), "/api/3/ztpf_automation_profile_steps/ps1", "/api/3/ztpf_automation_profile_steps/ps2"]);
    // per-column: the profiles' union intersected with the steps' union drops the other profile's step
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof"]);
    expect(vm.columns.find((c) => c.kind === "steps").items.map((n) => n.id)).toEqual(["/api/3/ztpf_automation_profile_steps/ps1"]);
    expect(vm.columns.find((c) => c.kind === "action").items.map((n) => n.name)).toEqual(["Act"]);
  });

  test("Ctrl+click toggles a staged box off again; release applies what is left", () => {
    const { vm } = boot();
    vm.cardClick(A("a1"), { ctrlKey: true });
    vm.cardClick(T("t1"), { ctrlKey: true });
    vm.cardClick(A("a1"), { ctrlKey: true });        // unstage a1
    expect(vm.staged).toEqual([T("t1")]);
    vm.applyStaged();
    expect(vm.focus).toEqual([T("t1")]);
  });

  test("each click adds a focus; clicking a selected box again deselects it", () => {
    const { vm } = boot();
    vm.cardClick(T("t1"));                            // plain: focus the template
    expect(vm.focus).toEqual([T("t1")]);
    vm.cardClick(A("a1"), { metaKey: true });         // stage on top of it
    expect(vm.staged).toEqual([T("t1"), A("a1")]);
    vm.applyStaged();
    expect(vm.focus).toEqual([T("t1"), A("a1")]);
    vm.cardClick(A("a1"));                            // already selected: deselect
    expect(vm.focus).toEqual([T("t1")]);
    vm.cardClick(A("a1"));                            // and re-add
    expect(vm.focus).toEqual([T("t1"), A("a1")]);
  });

  test("Show all clears a multi-selection", () => {
    const { vm } = boot();
    vm.cardClick(A("a1"), { ctrlKey: true });
    vm.cardClick(T("t1"), { ctrlKey: true });
    vm.applyStaged();
    vm.clearFocus();
    expect(vm.focus).toEqual([]);
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);
  });

  test("staging two profiles then drilling into an action keeps the profiles and narrows to what they share", () => {
    const { vm } = boot({ p2: true });
    vm.cardClick(P("p1"), { ctrlKey: true });
    vm.cardClick(P("p2"), { ctrlKey: true });
    vm.applyStaged();
    expect(vm.focus).toEqual([P("p1"), P("p2")]);
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof", "Prof2"]);
    vm.cardClick(A("a1"));                            // drill: the board narrows to what they share
    expect(vm.focus).toEqual([P("p1"), P("p2"), A("a1")]);
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof", "Prof2"]);
    expect(vm.columns.find((c) => c.kind === "action").items.map((n) => n.name)).toEqual(["Act"]);
  });

  test("clicking one selected profile of a pair de-selects just it; clicking it again joins the selection", () => {
    const { vm } = boot({ p2: true });
    vm.cardClick(P("p1"), { ctrlKey: true });
    vm.cardClick(P("p2"), { ctrlKey: true });
    vm.applyStaged();
    vm.cardClick(P("p1"));                            // de-select one at a time
    expect(vm.focus).toEqual([P("p2")]);
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof2"]);
    vm.cardClick(P("p1"));                            // same column as the selection: it joins again
    expect(vm.focus).toEqual([P("p2"), P("p1")]);
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof", "Prof2"]);
    vm.cardClick(P("p2"));
    vm.cardClick(P("p1"));                            // the last one gone: the full board
    expect(vm.focus).toEqual([]);
    expect(vm.stepsFor).toBe(null);
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 1, 2]);
  });

  test("a column's Clear button drops that column's selection and keeps the others", () => {
    const { vm } = boot({ p2: true });
    vm.cardClick(P("p1"), { ctrlKey: true });
    vm.cardClick(P("p2"), { ctrlKey: true });
    vm.applyStaged();
    vm.cardClick(A("a1"));                            // drill: per-column selection
    vm.toggleSteps(P("p1"));
    expect(vm.colSelected("profile")).toBe(true);
    expect(vm.colSelected("action")).toBe(true);
    expect(vm.colSelected("template")).toBe(false);
    vm.clearCol("profile");                           // drop both profiles: the action's own chain shows
    expect(vm.focus).toEqual([A("a1")]);
    expect(vm.colSelected("profile")).toBe(false);
    expect(vm.stepsFor).toBe(P("p1"));                // the pinned profile is still on the board (the action's chain)
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof", "Prof2"]);
    vm.clearCol("action");                            // the last selection gone: the full board
    expect(vm.focus).toEqual([]);
    expect(vm.stepsFor).toBe(null);
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 1, 2]);
  });

  test("loads every module and lays the four columns out", () => {
    const { vm } = boot();
    expect(vm.state).toBe("ready");
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);
    expect(vm.model.nodes[A("a1")].uses.count).toBe(3);
  });

  test("focus narrows the board to the record and its neighbours; clearing restores it", () => {
    const { vm, $scope } = boot();
    vm.focusOn(A("a1"));
    expect(vm.columns.map((c) => c.items.map((n) => n.name))).toEqual([["Prof"], ["Act"], [], ["Src"]]);
    vm.clearFocus();
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);
    $scope.$destroy();
  });

  test("a bad drop sets an error notice and sends nothing", () => {
    const { vm, $httpBackend } = boot();
    vm.dragStart(A("a1"));
    vm.drop(T("t1"));                                // an action cannot be dropped on a template
    expect(vm.notice.kind).toBe("error");
    $httpBackend.verifyNoOutstandingRequest();
  });

  test("canDrop is true only for targets that accept the dragged record", () => {
    const { vm } = boot();
    vm.dragStart(A("a1"));
    expect(vm.canDrop(P("p1"))).toBe(true);
    expect(vm.canDrop(T("t1"))).toBe(false);
  });

  test("dropping a data source on a template PUTs the old links plus the new one", () => {
    const { vm, $httpBackend } = boot();
    let sent;
    $httpBackend.expectPUT(T("t1"), (b) => { sent = JSON.parse(b); return true; }).respond({});
    vm.dragStart(S("s1"));
    vm.drop(T("t1"));
    $httpBackend.verifyNoOutstandingRequest();   // a drop alone writes nothing
    vm.confirm();
    // the live read of the record's links, the write, then the reload
    $httpBackend.flush();
    expect(sent).toEqual({ ztpfMetadataSources: [S("s2"), S("s1")] });
  });

  test("dropping an action on a profile fires the playbook's manual route on that profile", () => {
    const { vm, $httpBackend } = boot();
    $httpBackend.expectPOST(/\/api\/query\/workflows/).respond({ "hydra:member": [
      { uuid: "pb-uuid", name: "Add Step", steps: [{ arguments: { route: "r-1" } }] }] });
    let sent;
    $httpBackend.expectPOST("/api/triggers/1/action/r-1", (b) => { sent = JSON.parse(b); return true; }).respond({});
    vm.dragStart(A("a1"));
    vm.drop(P("p1"));
    vm.confirm();
    $httpBackend.flush();
    expect(sent).toEqual({ __uuid: "pb-uuid", __resource: "ztpf_automation_profiles", records: [P("p1")] });
    expect(vm.notice.kind).toBe("info");
    expect(vm.notice.text).toContain("Act");
  });

  test("a missing playbook is reported, not swallowed", () => {
    const { vm, $httpBackend } = boot();
    $httpBackend.expectPOST(/\/api\/query\/workflows/).respond({ "hydra:member": [] });
    vm.dragStart(A("a1"));
    vm.drop(P("p1"));
    vm.confirm();
    $httpBackend.flush();
    expect(vm.notice.kind).toBe("error");
    expect(vm.notice.text).toMatch(/not on this system/);
  });

  test("while a data source is held: templates and actions are targets, the box under the pointer is over, a wrong box refuses", () => {
    const { vm } = boot();
    expect(vm.dropState(T("t1"))).toBe("");                 // nothing held
    vm.dragStart(S("s1"));
    expect(vm.dropState(S("s1"))).toBe("held");
    expect(vm.dropState(T("t1"))).toBe("target");
    expect(vm.dropState(A("a1"))).toBe("");                 // s1 is already linked to a1
    expect(vm.dropState(P("p1"))).toBe("");
    vm.overStart(T("t1"));
    expect(vm.dropState(T("t1"))).toBe("over");
    vm.overStart(P("p1"));
    expect(vm.dropState(P("p1"))).toBe("refuse");
    expect(vm.dropState(T("t1"))).toBe("target");            // no longer hovered
  });

  test("leaving a box clears only that box's hover; ending the drag clears everything", () => {
    const { vm } = boot();
    vm.dragStart(A("a1"));
    vm.overStart(P("p1"));
    vm.overEnd(T("t1"));                                     // a different box's leave
    expect(vm.dropHover).toBe(P("p1"));
    vm.overEnd(P("p1"));
    expect(vm.dropHover).toBe(null);
    vm.overStart(P("p1"));
    vm.dragEnd();
    expect(vm.dragging).toBe(null);
    expect(vm.dropHover).toBe(null);
    expect(vm.dropState(P("p1"))).toBe("");
  });

  test("a drop only opens a confirmation that says what will happen", () => {
    const { vm, $httpBackend } = boot();
    vm.dragStart(A("a1"));
    vm.drop(P("p1"));
    expect(vm.pending.title).toBe("Add a step to Prof?");
    expect(vm.pending.detail).toContain("Act");
    expect(vm.pending.yes).toBe("Add step");
    $httpBackend.verifyNoOutstandingRequest();
    vm.cancelPending();
    vm.dragStart(S("s1"));
    vm.drop(T("t1"));
    expect(vm.pending.title).toBe("Link Src to Tpl?");
    expect(vm.pending.detail).toContain("Nothing is removed");
  });

  test("cancelling sends nothing and clears the confirmation", () => {
    const { vm, $httpBackend } = boot();
    vm.dragStart(S("s1"));
    vm.drop(T("t1"));
    vm.cancelPending();
    expect(vm.pending).toBe(null);
    vm.confirm();                                   // nothing pending: a no-op
    $httpBackend.verifyNoOutstandingRequest();
  });

  test("a refused drop opens no confirmation", () => {
    const { vm } = boot();
    vm.dragStart(A("a1"));
    vm.drop(T("t1"));
    expect(vm.pending).toBe(null);
    expect(vm.notice.kind).toBe("error");
  });

  test("nothing is loaded yet at construction, and the board says so per column", () => {
    const { vm } = boot({ noFlush: true });
    expect(vm.loadingAny()).toBe(true);
    expect(vm.progress.done).toBe(0);
    expect(vm.progress.total).toBe(7);
    ["source", "template", "action", "profile"].forEach((k) => expect(vm.isLoading(k)).toBe(true));
    expect(vm.loadingLabel).toContain("actions");
  });

  test("columns fill in as each dataset lands, not when the slowest does", () => {
    const { vm, $httpBackend } = boot({ noFlush: true });
    $httpBackend.flush(1);
    expect(vm.progress.done).toBe(1);
    expect(vm.loadingAny()).toBe(true);
    $httpBackend.flush(2);
    expect(vm.progress.done).toBe(3);
    const filled = vm.columns.filter((c) => c.items.length).length;
    expect(filled).toBeGreaterThan(0);
    expect(filled).toBeLessThan(4);
    $httpBackend.flush();
    expect(vm.progress.done).toBe(7);
    expect(vm.loadingAny()).toBe(false);
    expect(vm.loadingLabel).toBe("");
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);
  });

  test("a dataset that fails is reported and the rest of the board still loads", () => {
    const { vm } = boot({ usageFails: true });
    expect(vm.progress.errors).toHaveLength(1);                  // runs use the other body: they loaded
    expect(vm.progress.errors[0]).toMatch(/usage.*boom/);
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);
    expect(vm.model.nodes[A("a1")].uses.count).toBe(0);
  });

  test("the lists ask for projected fields only, never the heavy relationship expansion", () => {
    const { $httpBackend } = boot({ noFlush: true });
    // a plain GET list (the 18 MB / 7 s call) has no handler: it would throw here
    $httpBackend.flush();
    expect(true).toBe(true);
  });

  test("selecting a box reads that one record for its fields; a second select is cached", () => {
    const { vm, $httpBackend } = boot();
    vm.select(T("t1"));
    expect(vm.detailOf(T("t1")).state).toBe("loading");
    $httpBackend.flush();
    expect(vm.detailOf(T("t1")).state).toBe("ready");
    expect(vm.detailOf(T("t1")).fields.map((f) => f.key)).toEqual(["script", "exampleJinjaVars"]);
    vm.select(T("t1")); vm.select(T("t1"));            // close, reopen
    $httpBackend.verifyNoOutstandingRequest();
  });

  test("long text folds until asked for", () => {
    const { vm } = boot();
    expect(vm.isLong("a\nb")).toBe(false);
    expect(vm.isLong(Array(12).fill("line").join("\n"))).toBe(false);   // short enough to render expanded
    expect(vm.isLong(Array(31).fill("line").join("\n"))).toBe(true);    // only very long text clamps
    expect(vm.isLong("x".repeat(3001))).toBe(true);
    expect(vm.isExpanded(T("t1"), "script")).toBe(false);
    vm.toggle(T("t1"), "script");
    expect(vm.isExpanded(T("t1"), "script")).toBe(true);
    vm.toggle(T("t1"), "script");
    expect(vm.isExpanded(T("t1"), "script")).toBe(false);
  });

  test("a template or a profile cannot be picked up at all", () => {
    const { vm } = boot();
    expect(vm.canDrag(T("t1"))).toBe(false);
    expect(vm.canDrag(P("p1"))).toBe(false);
    expect(vm.canDrag(A("a1"))).toBe(true);
    expect(vm.canDrag(S("s1"))).toBe(true);
    vm.dragStart(T("t1"));
    expect(vm.dragging).toBe(null);
    expect(vm.dropState(P("p1"))).toBe("");          // nothing lights up
    vm.dragStart(S("s1"));
    expect(vm.dragging).toBe(S("s1"));
  });

  test("clear filters appears only while a filter is set, and resets the text and every pill", () => {
    const { vm, $scope } = boot();
    expect(vm.filtersActive()).toBe(false);
    vm.text = "  ";                                   // blank text is not a filter
    expect(vm.filtersActive()).toBe(false);
    vm.text = "tpl";
    expect(vm.filtersActive()).toBe(true);
    vm.kinds.profile = false;
    vm.clearFilters();
    expect(vm.text).toBe("");
    expect(vm.kinds).toEqual({ source: true, template: true, action: true, profile: true });
    expect(vm.filtersActive()).toBe(false);
    vm.kinds.action = false;                           // a pill alone counts
    expect(vm.filtersActive()).toBe(true);
    $scope.$digest();
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 0, 1, 2]);
    vm.clearFilters();
    $scope.$digest();
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 1, 2]);
  });

  test("a drop writes from the record's links as they are NOW, not as the board last loaded them", () => {
    const { vm, $httpBackend } = boot();
    let readBody, sent;
    $httpBackend.expectPOST(/\/api\/query\/ztpf_templates/, (b) => { readBody = JSON.parse(b); return true; })
      .respond({ "hydra:member": [{ ztpfMetadataSources: [{ "@id": S("s2") }, { "@id": S("fresh") }] }] });
    $httpBackend.expectPUT(T("t1"), (b) => { sent = JSON.parse(b); return true; }).respond({});
    vm.dragStart(S("s1")); vm.drop(T("t1")); vm.confirm();
    $httpBackend.flush();
    expect(readBody.filters).toEqual([{ field: "uuid", operator: "eq", value: "t1" }]);
    expect(sent.ztpfMetadataSources).toEqual([S("s2"), S("fresh"), S("s1")]);    // the link made elsewhere is kept
  });

  test("run history reaches the cards: a profile and an action", () => {
    const { vm } = boot();
    expect(vm.model.nodes[A("a1")].runs.runCount).toBe(1);
    expect(vm.model.nodes[P("p1")].runs.runCount).toBe(1);        // its one step list matches the run
    expect(vm.hasRuns(vm.model.nodes[P("p1")])).toBe(true);
    expect(vm.statusClass("Complete")).toBe("ok");
    expect(vm.statusClass("Fail")).toBe("bad");
    expect(vm.statusClass("Running")).toBe("run");
  });

  test("opening the history reads the audit log and lists the changes; opening a box closes it", () => {
    const link = { id: 1, operation: "Link", entityType: "ztpf_metadata_sources", entityUuid: "s2", displayName: "Src2", user: "CS Admin",
      transactionDate: 1790000000000, linkEntityDetails: { iri: T("t1"), type: "ztpf_templates", displayName: "Tpl" } };
    const { vm, $httpBackend } = boot({ audit: { link: [link] } });
    vm.openHistory();
    expect(vm.history.state).toBe("loading");
    $httpBackend.flush();
    expect(vm.history.state).toBe("ready");
    expect(vm.history.items).toHaveLength(1);
    expect(vm.historyText(vm.history.items[0])).toBe("Linked data source Src2 to template Tpl");
    expect(vm.history.items[0].undo).toBe("unlink");                // t1 is linked to s2 in the model
    vm.select(T("t1"));
    expect(vm.historyOpen).toBe(false);
  });

  test("undoing a link asks first, then removes just that source from the live list", () => {
    const link = { id: 1, operation: "Link", entityType: "ztpf_metadata_sources", entityUuid: "s2", displayName: "Src2", user: "CS Admin",
      transactionDate: 1790000000000, linkEntityDetails: { iri: T("t1"), type: "ztpf_templates", displayName: "Tpl" } };
    const { vm, $httpBackend } = boot({ audit: { link: [link] } });
    vm.openHistory(); $httpBackend.flush();
    vm.undo(vm.history.items[0]);
    expect(vm.pending.title).toBe("Remove Src2 from Tpl?");
    expect(vm.pending.yes).toBe("Unlink");
    $httpBackend.verifyNoOutstandingRequest();                       // asking writes nothing
    let sent;
    $httpBackend.expectPOST(/\/api\/query\/ztpf_templates/).respond({ "hydra:member": [{ ztpfMetadataSources: [{ "@id": S("s2") }, { "@id": S("keep") }] }] });
    $httpBackend.expectPUT(T("t1"), (b) => { sent = JSON.parse(b); return true; }).respond({});
    vm.confirm();
    $httpBackend.flush();
    expect(sent).toEqual({ ztpfMetadataSources: [S("keep")] });
    expect(vm.notice.text).toBe("Unlinked Src2 from Tpl.");
  });

  test("undoing a step addition deletes that step after a confirmation", () => {
    const row = { id: 9, operation: "Create", entityType: "ztpf_automation_profile_steps", entityUuid: "ps1", user: "CS Admin",
      transactionDate: 1790000000000, data: { "@id": "/api/3/ztpf_automation_profile_steps/ps1", Name: "Step", "Step Number": 1, "Automation Action": "Act", "Automation Profile": "Prof" } };
    const { vm, $httpBackend } = boot({ audit: { create: [row] } });
    vm.openHistory(); $httpBackend.flush();
    const it = vm.history.items[0];
    expect(it.undo).toBe("delete");
    vm.undo(it);
    expect(vm.pending.title).toBe("Delete step 1 from Prof?");
    expect(vm.pending.detail).toContain("a gap is left");
    $httpBackend.expectDELETE("/api/3/ztpf_automation_profile_steps/ps1").respond({});
    vm.confirm();
    $httpBackend.flush();
    expect(vm.notice.text).toBe("Deleted step \"Step\" from Prof.");
  });

  test("an audit log that cannot be read is reported", () => {
    const { vm, $httpBackend } = boot({ auditFails: true });
    vm.openHistory(); $httpBackend.flush();
    expect(vm.history.state).toBe("error");
    expect(vm.history.error).toBe("audit down");
  });

  test("Escape backs out one layer at a time: the confirmation, then the history, then the card", () => {
    const { vm, $scope } = boot();
    const esc = () => window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
    vm.select(T("t1"));
    vm.pending = { op: "link", plan: {}, title: "x", detail: "", yes: "y" };
    esc(); expect(vm.pending).toBe(null);          expect(vm.selected).toBe(T("t1"));
    esc(); expect(vm.selected).toBe(null);
    vm.historyOpen = true;
    esc(); expect(vm.historyOpen).toBe(false);
    $scope.$destroy();
  });

  describe("card layout", () => {
    const KEY = "ztpTemplateMap.layout";
    beforeEach(() => window.localStorage.removeItem(KEY));
    afterAll(() => window.localStorage.removeItem(KEY));

    test("defaults to pulse, applies a choice, stores it, and ignores unknown values", () => {
      const { vm } = boot();
      expect(vm.layout).toBe("pulse");
      vm.setLayout("runs");
      expect(vm.layout).toBe("runs");
      vm.setLayout("bogus");
      expect(vm.layout).toBe("runs");
      expect(window.localStorage.getItem(KEY)).toBe("runs");
    });

    test("a stored choice is used after a reload", () => {
      window.localStorage.setItem(KEY, "links");
      expect(boot().vm.layout).toBe("links");
    });

    test("a stored value that is not a layout falls back to pulse", () => {
      window.localStorage.setItem(KEY, "garbage");
      expect(boot().vm.layout).toBe("pulse");
    });
  });

  test("the hover text carries every figure of the card", () => {
    const { vm } = boot();
    expect(vm.cardTip(vm.model.nodes[A("a1")])).toMatch(/^.+ \| 3 device steps, last \d{4}-\d\d-\d\d \| 1 profile$/);
    expect(vm.cardTip(vm.model.nodes[P("p1")])).toContain("1 runs on 1 devices");
  });

  test("relationship words agree with their count", () => {
    const { vm } = boot();
    expect(vm.relWord("profile", 1)).toBe("profile");
    expect(vm.relWord("profile", 3)).toBe("profiles");
    expect(vm.relWord("source", 1)).toBe("data source");
    expect(vm.relLabel("template", 2)).toBe("2 related templates");
  });

  describe("detail placement", () => {
    const KEY = "ztpTemplateMap.placement";
    beforeEach(() => window.localStorage.removeItem(KEY));
    afterAll(() => window.localStorage.removeItem(KEY));

    test("defaults to anchored, stores a choice, and ignores unknown values", () => {
      const { vm } = boot();
      expect(vm.placement).toBe("anchored");
      vm.setPlacement("dock");
      expect(vm.placement).toBe("dock");
      vm.setPlacement("bogus");
      expect(vm.placement).toBe("dock");
      expect(window.localStorage.getItem(KEY)).toBe("dock");
    });

    test("a stored choice is used after a reload", () => {
      window.localStorage.setItem(KEY, "dock");
      expect(boot().vm.placement).toBe("dock");
    });

    test("Side was removed: a stored \"side\" falls back to the popover and cannot be chosen", () => {
      window.localStorage.setItem(KEY, "side");
      const { vm } = boot();
      expect(vm.placement).toBe("anchored");
      expect(vm.placements.map((p) => p.id)).toEqual(["anchored", "dock"]);
      vm.setPlacement("side");
      expect(vm.placement).toBe("anchored");
    });

    test("an unknown stored value falls back to the popover", () => {
      window.localStorage.setItem(KEY, "elsewhere");
      expect(boot().vm.placement).toBe("anchored");
    });

    function evAt(root, card) {
      return { currentTarget: Object.assign(card, { closest: () => root }) };
    }
    const rect = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });

    test("the popover opens to the right of a card that has room, level with it", () => {
      const { vm } = boot();
      vm.setPlacement("anchored");
      const root = { getBoundingClientRect: () => rect(0, 0, 1400, 900) };
      const card = { getBoundingClientRect: () => rect(100, 200, 260, 60) };
      vm.select(T("t1"), evAt(root, card));
      expect(vm.panelStyle()).toEqual({ left: "372px", top: "200px", right: "auto", maxHeight: "696px" });
    });

    test("with no room on the right it flips to the left of the card", () => {
      const { vm } = boot();
      vm.setPlacement("anchored");
      const root = { getBoundingClientRect: () => rect(0, 0, 1000, 900) };
      const card = { getBoundingClientRect: () => rect(700, 100, 260, 60) };
      vm.select(T("t1"), evAt(root, card));
      expect(vm.panelStyle().left).toBe(700 - 12 - 380 + "px");
    });

    test("the popover never leaves the widget, and other placements carry no inline position", () => {
      const { vm } = boot();
      vm.setPlacement("anchored");
      const root = { getBoundingClientRect: () => rect(0, 0, 500, 900) };       // too narrow for either side
      const card = { getBoundingClientRect: () => rect(100, 50, 260, 60) };
      vm.select(T("t1"), evAt(root, card));
      const left = parseInt(vm.panelStyle().left, 10);
      expect(left).toBeGreaterThanOrEqual(4);
      expect(left + 380).toBeLessThanOrEqual(500 - 4 + 0.5);
      vm.setPlacement("dock");
      expect(vm.panelStyle()).toEqual({});
    });

    test("on a short board the popover is clamped to the widget's height, never hanging below it", () => {
      const { vm } = boot();
      vm.setPlacement("anchored");
      const root = { getBoundingClientRect: () => rect(0, 0, 1400, 400) };          // a focused view: three cards
      const card = { getBoundingClientRect: () => rect(100, 300, 260, 60) };
      vm.select(T("t1"), evAt(root, card));
      const st = vm.panelStyle();
      const top = parseInt(st.top, 10), maxH = parseInt(st.maxHeight, 10);
      expect(top + maxH).toBeLessThanOrEqual(400);                                   // inside the widget
      expect(maxH).toBeGreaterThanOrEqual(356);                                      // still usable
    });

    test("selecting without an event (keyboard, code) leaves no anchor and does not throw", () => {
      const { vm } = boot();
      vm.setPlacement("anchored");
      expect(() => vm.select(T("t1"))).not.toThrow();
      expect(vm.panelStyle()).toEqual({});
    });
  });

  test("new layouts are offered, and health and trend helpers read the model", () => {
    const { vm } = boot();
    expect(vm.layouts.map((l) => l.id)).toEqual(["pulse", "runs", "links", "health", "trend", "steps"]);
    const prof = vm.model.nodes[P("p1")];
    expect(vm.railClass(prof)).toBe("rail-ok");                       // its one run completed
    expect(vm.healthText(prof)).toBe("Healthy");
    const idle = vm.model.nodes[S("s2")];
    expect(vm.healthText(idle)).toBe("Unused");
    expect(vm.railClass(idle)).toBe("rail-none");
    expect(vm.barH(0, 5)).toBe(1);
    expect(vm.barH(5, 5)).toBe(28);
    expect(vm.barH(1, 100)).toBe(3);                                  // never invisible
  });

  test("a profile with no attributed runs says so honestly", () => {
    const { vm } = boot();
    expect(vm.noRunsText({ actionRuns: { runCount: 0 } })).toBe("No runs");
    expect(vm.noRunsText({ actionRuns: { runCount: 15 } })).toBe("None tied to this profile; its actions ran 15 times");
    expect(vm.noRunsText({ actionRuns: { runCount: 1 } })).toBe("None tied to this profile; its actions ran 1 time");
  });

  describe("info panel", () => {
    test("opens and closes, takes the place of a card or the history, and is replaced by them", () => {
      const { vm, $httpBackend } = boot();
      vm.select(T("t1"));
      expect(vm.selected).toBe(T("t1"));
      vm.openInfo();
      expect(vm.infoOpen).toBe(true);
      expect(vm.selected).toBe(null);
      vm.select(T("t1"));
      expect(vm.infoOpen).toBe(false);
      vm.openInfo();
      vm.openHistory();
      expect(vm.infoOpen).toBe(false);
      expect(vm.historyOpen).toBe(true);
      $httpBackend.flush();
      vm.openInfo();
      expect(vm.historyOpen).toBe(false);
      vm.openInfo();
      expect(vm.infoOpen).toBe(false);
    });

    test("its thresholds are the ones the cards use", () => {
      const { vm } = boot();
      const tm = window.tplMap;
      expect(vm.thresholds).toEqual({ fresh: tm.FRESH_DAYS, warm: tm.WARM_DAYS, strip: tm.STRIP_LEN, weeks: tm.WEEKS });
      const now = Date.UTC(2026, 11, 1), day = (n) => now / 1000 - n * 86400;
      expect(tm.freshness(day(tm.FRESH_DAYS - 1), now)).toBe("fresh");
      expect(tm.freshness(day(tm.FRESH_DAYS + 1), now)).toBe("warm");
      expect(tm.freshness(day(tm.WARM_DAYS + 1), now)).toBe("cold");
    });

    test("Escape closes it before the history or a card", () => {
      const { vm, $scope } = boot();
      const esc = () => window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
      vm.infoOpen = true;
      esc();
      expect(vm.infoOpen).toBe(false);
      $scope.$destroy();
    });
  });


  test("no Steps column until a profile's Steps button is clicked", () => {
    const { vm } = boot();
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);
    vm.toggleSteps(P("p1"));
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "steps", "action", "template", "source"]);
  });

  test("with Actions moved ahead of Profiles the pinned Steps column goes on the left side", () => {
    window.localStorage.setItem(COLS, JSON.stringify(["action", "profile", "template", "source"]));
    const { vm } = boot();
    vm.toggleSteps(P("p1"));
    expect(vm.columns.map((c) => c.kind)).toEqual(["action", "steps", "profile", "template", "source"]);
  });

  test("opening a second profile's steps closes the first; clicking the open one toggles it shut", () => {
    const { vm } = boot();
    vm.toggleSteps(P("p1"));
    vm.toggleSteps(P("p2"));                       // p2 is not in the board: column drops out entirely
    expect(vm.stepsFor).toBe(P("p2"));
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);
    vm.toggleSteps(P("p1"));                       // reopening p1 shows its steps
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "steps", "action", "template", "source"]);
    vm.toggleSteps(P("p1"));                       // clicking the open one closes it
    expect(vm.stepsFor).toBe(null);
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);
  });

  test("the pinned Steps column shows only that profile's steps, numbered", () => {
    const { vm } = boot();
    vm.toggleSteps(P("p1"));
    const col = vm.columns.find((c) => c.kind === "steps");
    expect(col.items).toHaveLength(1);
    expect(col.items[0].kind).toBe("step");
    expect(col.items[0].sequence).toBe(1);
    expect(col.items[0].name).toBe("Step");
  });

  test("hiding the Profiles pill also hides the open steps column", () => {
    const { vm, $scope } = boot();
    vm.toggleSteps(P("p1"));
    vm.kinds.profile = false;                         // hide the pill
    $scope.$digest();
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);
  });

  test("clicking a step card focuses the step itself; de-selecting it keeps the other selections", () => {
    const { vm } = boot();
    vm.toggleSteps(P("p1"));                           // steps render only when the button pins them
    const step = vm.columns.find((c) => c.kind === "steps").items[0];
    vm.cardClick(P("p1"));                             // focusing the profile does NOT add a Steps column...
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "steps", "action", "template", "source"]);
    vm.toggleSteps(P("p1"));                           // open it again
    vm.stepClick(step, {});
    expect(vm.focus).toEqual([P("p1"), step.id]);      // the step joins the focus; nothing is dropped
    vm.stepClick(step, {});                            // de-selecting the step keeps the profile
    expect(vm.focus).toEqual([P("p1")]);
  });

  test("a step click stages the step under Ctrl", () => {
    const { vm } = boot();
    const step = vm.model.nodes["/api/3/ztpf_automation_profile_steps/ps1"];
    vm.stepClick(step, { ctrlKey: true });
    expect(vm.focus).toEqual([]);                    // staged, not applied
    expect(vm.staged).toEqual([step.id]);
    vm.applyStaged();
    expect(vm.focus).toEqual([step.id]);
  });

  test("opening a step reads the record and shows its arguments", () => {
    const { vm, $httpBackend } = boot();
    const STEP = "/api/3/ztpf_automation_profile_steps/ps1";
    $httpBackend.whenGET(STEP).respond({
      "@id": STEP, stepSequence: 1, name: "Step", triggerKey: "ZTPF Validate Data",
      stepARGS: "--device {{ device }} --force",
      ztpfAutomationProfiles: { "@id": P("p1"), name: "Prof" },
      ztpfAutomationActions: { "@id": A("a1"), name: "Act" },
    });
    vm.select(STEP);
    $httpBackend.flush();
    const d = vm.detailOf(STEP);
    expect(d.state).toBe("ready");
    const keys = d.fields.map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(["stepSequence", "name", "triggerKey", "stepARGS", "profile", "action"]));
    expect(d.fields.find((f) => f.key === "stepARGS").value).toContain("--device");
  });

  test("the widget exposes its version, shown by default", () => {
    const { vm } = boot();
    const info = require("../widget/info.json");
    expect(vm.widgetVersion).toBe(info.version);
    expect(vm.showVersion).toBe(true);
  });

  test("the pinned Steps column cannot be reordered", () => {
    const { vm } = boot();
    vm.toggleSteps(P("p1"));
    const withSteps = vm.columns.map((c) => c.kind);
    vm.dropCol("steps", "action");
    vm.dropCol("action", "steps");
    expect(vm.columns.map((c) => c.kind)).toEqual(withSteps);
    expect(window.localStorage.getItem(COLS)).toBe(null);
  });

  test("a step box is not a drop target while dragging a card", () => {
    const { vm } = boot();
    const step = vm.model.nodes["/api/3/ztpf_automation_profile_steps/ps1"];
    vm.dragStart(A("a1"));
    expect(vm.dropState(step.id)).toBe("");          // not an accepting target: no highlight
    vm.overStart(step.id);                            // pointer over it: explicitly refused
    expect(vm.dropState(step.id)).toBe("refuse");
  });


  test("clicking a profile never shows steps unless the Steps button is pushed", () => {
    const { vm } = boot();
    vm.cardClick(P("p1"));
    const kinds = vm.columns.map((c) => c.kind);
    expect(kinds).not.toContain("steps");
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 0, 1]);
  });

  test("clicking an action shows the chain but no steps until the Steps button is pushed; then only that profile's steps show", () => {
    const { vm } = boot();
    vm.cardClick(A("a1"));
    expect(vm.columns.map((c) => c.kind)).not.toContain("steps");
    vm.toggleSteps(P("p1"));                           // pin p1's steps
    const steps = vm.columns.find((c) => c.kind === "steps").items;
    expect(steps.map((n) => n.name)).toEqual(["Step"]);
    expect(vm.columns.find((c) => c.kind === "action").items.map((n) => n.name)).toEqual(["Act"]);
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof"]);
  });

  test("clicking a step narrows to that step; Show all clears every selection and collapses the steps", () => {
    const { vm } = boot();
    const STEP = "/api/3/ztpf_automation_profile_steps/ps1";
    vm.toggleSteps(P("p1"));                           // steps only via the button
    vm.cardClick(A("a1"));
    vm.cardClick(STEP);
    expect(vm.focus).toEqual([A("a1"), STEP]);
    vm.clearFocus();                                   // the Show all button calls this
    expect(vm.focus).toEqual([]);
    expect(vm.stepsFor).toBe(null);                    // Show all also collapses an open Steps column
    expect(vm.columns.map((c) => c.kind)).toEqual(["profile", "action", "template", "source"]);
  });

  test("clicking an action after a profile narrows to the two clicked records, not the action's other users", () => {
    const { vm } = boot();
    vm.cardClick(P("p1"));                             // the profile: its chain
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof"]);
    expect(vm.columns.find((c) => c.kind === "action").items.map((n) => n.name)).toEqual(["Act"]);
    vm.cardClick(A("a1"));                             // drill into the action: only what the two share
    expect(vm.focus).toEqual([P("p1"), A("a1")]);
    expect(vm.columns.find((c) => c.kind === "profile").items.map((n) => n.name)).toEqual(["Prof"]);
    expect(vm.columns.find((c) => c.kind === "action").items.map((n) => n.name)).toEqual(["Act"]);
    vm.cardClick(A("a1"));                             // clicking the last click again steps back to the profile
    expect(vm.focus).toEqual([P("p1")]);
  });

  test("with a profile and action on the path, the open Steps column shows only the step linking them", () => {
    const { vm } = boot();
    vm.cardClick(P("p1"));
    vm.cardClick(A("a1"));
    vm.toggleSteps(P("p1"));
    const steps = vm.columns.find((c) => c.kind === "steps").items;
    expect(steps.map((n) => n.id)).toEqual(["/api/3/ztpf_automation_profile_steps/ps1"]);
    vm.clearFocus();                                   // Show all collapses the column as well
    expect(vm.columns.map((c) => c.kind)).not.toContain("steps");
  });

  test("clicking the profile Steps button de-selects focused steps", () => {
    const { vm } = boot();
    const STEP = "/api/3/ztpf_automation_profile_steps/ps1";
    vm.toggleSteps(P("p1"));
    vm.cardClick(STEP);                                // focus the step
    expect(vm.focus).toEqual([STEP]);
    vm.toggleSteps(P("p1"));                           // close the pinned steps...
    expect(vm.focus).toEqual([]);                      // ...and focused steps are de-selected
    expect(vm.stepsFor).toBe(null);
    vm.toggleSteps(P("p1"));                           // open again
    expect(vm.stepsFor).toBe(P("p1"));
  });

  test("open record falls back to the module route when the state is unknown", () => {
    const { vm } = boot();
    const opened = [];
    const origOpen = window.open;
    window.open = (href, target) => { opened.push([href, target]); return null; };
    vm.openRecord(vm.model.nodes[A("a1")]);
    window.open = origOpen;
    expect(opened).toEqual([["/modules/ztpf_automation_actions/a1", "_blank"]]);
  });

  test("the focus bar counts chain records the text filter hides and Clear filter restores them", () => {
    const { vm, $scope } = boot();
    vm.text = "Act";                                   // only the action matches
    $scope.$digest();
    vm.cardClick(A("a1"));                             // focus the action; its neighbours are off-screen
    expect(vm.hiddenByFilter).toBe(3);                 // Prof, Step, Src
    vm.text = "";                                      // clear the filter
    $scope.$digest();
    expect(vm.hiddenByFilter).toBe(0);
    expect(vm.columns.map((c) => c.items.length)).toEqual([1, 1, 0, 1]);
  });
});
