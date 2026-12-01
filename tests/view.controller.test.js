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
const CTRL = "ztpTemplateMap100DevCtrl";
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
    list(/\/api\/query\/ztpf_automation_profiles\?/, [{ "@id": P("p1"), name: "Prof" }]);
    list(/\/api\/query\/ztpf_automation_profile_steps/, [
      { ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } }]);
    if (opts.usageFails) $httpBackend.whenPOST(/\/api\/query\/ztpf_device_automation_steps/).respond(500, { message: "boom" });
    else list(/\/api\/query\/ztpf_device_automation_steps/, [
      { action: "a1", n: 3, first: "2026-01-01 00:00:00", last: "2026-02-01 00:00:00" }]);
    // one full record, read when a box is opened
    $httpBackend.whenGET(T("t1")).respond({ "@id": T("t1"), name: "Tpl", script: "{{ data.x }}", exampleJinjaVars: { data: {} } });
    $httpBackend.whenGET(A("a1")).respond({ "@id": A("a1"), name: "Act", script: "go()" });
    out.$scope = $rootScope.$new();
    $controller(CTRL, { $scope: out.$scope, config: {} });
    out.vm = out.$scope.vm;
    if (!opts.noFlush) $httpBackend.flush();
  });
  return out;
}

describe("ztpTemplateMap view controller", () => {
  afterEach(() => { delete window.__x; });

  test("loads every module and lays the four columns out", () => {
    const { vm } = boot();
    expect(vm.state).toBe("ready");
    expect(vm.columns.map((c) => c.kind)).toEqual(["source", "template", "action", "profile"]);
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 1, 1]);
    expect(vm.model.nodes[A("a1")].uses.count).toBe(3);
  });

  test("focus narrows the board to the record and its neighbours; clearing restores it", () => {
    const { vm, $scope } = boot();
    vm.focusOn(A("a1"));
    expect(vm.columns.map((c) => c.items.map((n) => n.name))).toEqual([["Src"], [], ["Act"], ["Prof"]]);
    vm.clearFocus();
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 1, 1]);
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
    // the reload after the write
    $httpBackend.flush(1);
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
    expect(vm.progress.total).toBe(6);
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
    expect(vm.progress.done).toBe(6);
    expect(vm.loadingAny()).toBe(false);
    expect(vm.loadingLabel).toBe("");
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 1, 1]);
  });

  test("a dataset that fails is reported and the rest of the board still loads", () => {
    const { vm } = boot({ usageFails: true });
    expect(vm.progress.errors).toHaveLength(1);
    expect(vm.progress.errors[0]).toMatch(/usage.*boom/);
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 1, 1]);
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
    expect(vm.isLong(Array(12).fill("line").join("\n"))).toBe(true);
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
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 0, 1]);
    vm.clearFilters();
    $scope.$digest();
    expect(vm.columns.map((c) => c.items.length)).toEqual([2, 1, 1, 1]);
  });
});
