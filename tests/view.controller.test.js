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

function boot() {
  const out = {};
  ngModule("cybersponse", ($provide) => { $provide.value("config", {}); $provide.value("$state", {}); });
  ngInject(($rootScope, $controller, $httpBackend) => {
    out.$httpBackend = $httpBackend;
    $httpBackend.whenGET(/\/api\/3\/ztpf_metadata_sources/).respond({ "hydra:member": [
      { "@id": S("s1"), name: "Src", ztpfTemplates: [], ztpfAutomationActions: [] },
      { "@id": S("s2"), name: "Src2", ztpfTemplates: [], ztpfAutomationActions: [] }] });
    $httpBackend.whenGET(/\/api\/3\/ztpf_templates/).respond({ "hydra:member": [
      { "@id": T("t1"), name: "Tpl", ztpfMetadataSources: [{ "@id": S("s2") }], ztpfAutomationActions: [] }] });
    $httpBackend.whenGET(/\/api\/3\/ztpf_automation_actions/).respond({ "hydra:member": [
      { "@id": A("a1"), name: "Act", ztpfMetadataSources: [{ "@id": S("s1") }] }] });
    $httpBackend.whenGET(/\/api\/3\/ztpf_automation_profiles/).respond({ "hydra:member": [{ "@id": P("p1"), name: "Prof" }] });
    $httpBackend.whenGET(/\/api\/3\/ztpf_automation_profile_steps/).respond({ "hydra:member": [
      { ztpfAutomationActions: { "@id": A("a1") }, ztpfAutomationProfiles: { "@id": P("p1") } }] });
    $httpBackend.whenPOST(/\/api\/query\/ztpf_device_automation_steps/).respond({ "hydra:member": [
      { action: "a1", n: 3, first: "2026-01-01 00:00:00", last: "2026-02-01 00:00:00" }] });
    out.$scope = $rootScope.$new();
    $controller(CTRL, { $scope: out.$scope, config: {} });
    $httpBackend.flush();
    out.vm = out.$scope.vm;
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
    vm.dragStart(P("p1"));
    vm.drop(A("a1"));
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
    $httpBackend.flush();
    expect(vm.notice.kind).toBe("error");
    expect(vm.notice.text).toMatch(/not on this system/);
  });
});
