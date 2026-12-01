/* Copyright start
   MIT License
   Copyright (c) 2026 Dylan Spille
   Copyright end */
"use strict";
// VIEW controller. The harness/SOAR resolves the name as `<name><numericVersion>DevCtrl`
// -- ztpTemplateMap100DevCtrl for v1.0.0. `widget bump` rewrites the suffix; never hand-edit it.
//
// All the rules (nodes, edges, usage, focus, what a drop means) live in the pure
// module widgetAssets/js/tplMap.js (window.tplMap). This controller loads the
// records, holds the view state and performs the two drop actions:
//   action  -> profile          : run "Add Step from Action to Device or Automation Profile"
//   source  -> template/action  : PUT the relation on the target
(function () {
  angular
    .module("cybersponse")
    .controller("ztpTemplateMap100DevCtrl", ztpTemplateMap100DevCtrl)
    // One directive carries the drag and drop plumbing for a box, because
    // AngularJS has no ng-dragstart/ng-drop. It only forwards to the controller.
    .directive("ztpTmDnd", function () {
      return {
        restrict: "A",
        link: function (scope, el, attrs) {
          var node = el[0];
          var id = function () { return scope.$eval(attrs.ztpTmDnd); };
          var over = null;
          node.addEventListener("dragstart", function (e) {
            if (e.dataTransfer) { e.dataTransfer.setData("text/plain", id()); e.dataTransfer.effectAllowed = "copyMove"; }
            scope.$apply(function () { scope.$eval(attrs.ztpTmOnDrag, { $id: id() }); });
          });
          node.addEventListener("dragend", function () {
            scope.$apply(function () { scope.$eval(attrs.ztpTmOnDragEnd); });
          });
          node.addEventListener("dragover", function (e) {
            if (scope.$eval(attrs.ztpTmCanDrop, { $id: id() })) { e.preventDefault(); }
            // Tell the controller which box the pointer is over, once per change
            // (dragover fires every few ms; entering a child box fires dragleave on this one).
            if (over !== id()) {
              over = id();
              scope.$apply(function () { scope.$eval(attrs.ztpTmOnOver, { $id: over }); });
            }
          });
          node.addEventListener("dragleave", function (e) {
            if (e.relatedTarget && node.contains(e.relatedTarget)) return;
            over = null;
            scope.$apply(function () { scope.$eval(attrs.ztpTmOnLeave, { $id: id() }); });
          });
          node.addEventListener("dragenter", function (e) {
            if (scope.$eval(attrs.ztpTmCanDrop, { $id: id() })) { e.preventDefault(); }
          });
          node.addEventListener("drop", function (e) {
            e.preventDefault();
            over = null;
            scope.$apply(function () { scope.$eval(attrs.ztpTmOnDrop, { $id: id() }); });
          });
        },
      };
    });

  ztpTemplateMap100DevCtrl.$inject = ["$scope", "config", "$http", "$window", "$timeout", "$q", "$state"];

  function ztpTemplateMap100DevCtrl($scope, config, $http, $window, $timeout, $q, $state) {
    var tm = $window.tplMap;
    var PAGE = 500;
    var ADD_STEP_PLAYBOOK = "Add Step from Action to Device or Automation Profile";

    $scope.config = angular.extend({}, { title: "ZTPF Template Map", openInNewTab: true }, config || {});

    var vm = $scope.vm = {
      state: "loading",          // loading | ready | error
      error: "",
      text: "",
      kinds: { source: true, template: true, action: true, profile: true },
      kindList: tm.KINDS.map(function (k) { return { kind: k, label: tm.KIND_LABEL[k] }; }),
      model: null,
      focus: null,               // record id the board is narrowed to
      selected: null,            // record id shown in the detail panel
      hover: null,
      dragging: null,
      dropHover: null,           // the box the held record is currently over
      busy: false,
      pending: null,             // a drop waiting for the analyst's yes: {op, title, detail, yes, plan}
      notice: null,              // {kind: ok|error|info, text}
      columns: [],               // [{kind,label,items:[node]}]
      lines: [],                 // [{key,x1,y1,x2,y2,hot}]
      visible: {},
    };
    var raw = {};                // raw records, keyed by IRI, for relation writes

    // ---- load -----------------------------------------------------------------
    // Each dataset is its own request and the board redraws as each one lands, so the
    // first columns appear in about a second instead of waiting for the slowest.
    // Lists use a projected query (POST /api/query + __selectFields): a plain GET with
    // $relationships=true pulls every related step record along (18 MB and ~7 s for
    // the actions on a real box); the projection returns the same links in ~0.6 MB.
    // The big text fields (scripts, output templates, test data) are NOT in the list;
    // a single record is read when its box is opened.
    var LIST_FIELDS = {
      source: ["name", "uuid", "datakey", "type", "recordTags", "ztpfTemplates", "ztpfAutomationActions"],
      template: ["name", "uuid", "outputType", "recordTags", "ztpfMetadataSources", "ztpfAutomationActions"],
      action: ["name", "uuid", "category", "type", "recordTags", "ztpfMetadataSources", "ztpfTemplates"],
      profile: ["name", "uuid", "recordTags"],
    };
    var DATASETS = [
      { key: "sources", kind: "source", label: "data sources" },
      { key: "templates", kind: "template", label: "templates" },
      { key: "actions", kind: "action", label: "actions" },
      { key: "profiles", kind: "profile", label: "profiles" },
      { key: "profileSteps", label: "profile links" },
      { key: "usage", label: "usage" },
    ];
    function query(module, fields) {
      return $http.post("/api/query/" + module + "?$limit=" + PAGE, {
        logic: "AND", filters: [], sort: [], limit: PAGE, __selectFields: fields,
      }).then(function (r) { return (r.data && r.data["hydra:member"]) || []; });
    }
    function usageRows() {
      var body = {
        sort: [], limit: 5000, logic: "AND", filters: [],
        aggregates: [
          { operator: "groupby", field: "ztpfAutomationActions.uuid", alias: "action" },
          { operator: "count", field: "*", alias: "n" },
          { operator: "min", field: "stepStartTimestamp", alias: "first" },
          { operator: "max", field: "stepStartTimestamp", alias: "last" },
        ],
      };
      return $http.post("/api/query/ztpf_device_automation_steps?$limit=5000", body).then(function (r) {
        return (r.data && r.data["hydra:member"]) || [];
      });
    }
    function request(ds) {
      if (ds.kind) return query(tm.MODULES[ds.kind], LIST_FIELDS[ds.kind]);
      if (ds.key === "profileSteps") return query("ztpf_automation_profile_steps", ["stepSequence", "ztpfAutomationActions", "ztpfAutomationProfiles"]);
      return usageRows();   // a failure is reported in the banner, not swallowed
    }

    vm.progress = { loading: {}, done: 0, total: DATASETS.length, errors: [] };
    vm.loadingLabel = "";
    var data = {};
    var loadSeq = 0;

    function rebuild() {
      raw = {};
      ["sources", "templates", "actions"].forEach(function (k) {
        (data[k] || []).forEach(function (r) { raw[r["@id"]] = r; });
      });
      vm.model = tm.build(data);
      refresh();
    }

    function load() {
      var seq = ++loadSeq;
      // Keep the previous lists on screen and swap each one in as its new copy lands. Clearing
      // them first made the board shrink to a partial set and regrow, which rebuilt every box
      // (flicker, scroll position lost, a drag in progress dropped).
      vm.detail = {};
      vm.state = "ready";
      vm.error = "";
      vm.progress = { loading: {}, done: 0, total: DATASETS.length, errors: [] };
      DATASETS.forEach(function (ds) { vm.progress.loading[ds.key] = true; });
      vm.loadingLabel = "Loading " + DATASETS.map(function (d) { return d.label; }).join(", ");
      if (!vm.model) vm.model = tm.build({});
      refresh();
      DATASETS.forEach(function (ds) {
        request(ds).then(function (rows) {
          if (seq !== loadSeq) return;           // a newer load superseded this one
          data[ds.key] = rows;
        }, function (err) {
          if (seq !== loadSeq) return;
          data[ds.key] = [];
          vm.progress.errors.push("Could not load " + ds.label + ": " +
            ((err && err.data && (err.data.message || err.data["hydra:description"])) || (err && err.status) || "error"));
        }).then(function () {
          if (seq !== loadSeq) return;
          vm.progress.loading[ds.key] = false;
          vm.progress.done++;
          var still = DATASETS.filter(function (d) { return vm.progress.loading[d.key]; });
          vm.loadingLabel = still.length ? "Loading " + still.map(function (d) { return d.label; }).join(", ") : "";
          rebuild();
        });
      });
    }
    vm.isLoading = function (kind) {
      var ds = DATASETS.filter(function (d) { return d.kind === kind; })[0];
      return !!(ds && vm.progress.loading[ds.key]);
    };
    vm.loadingAny = function () { return vm.progress.done < vm.progress.total; };
    vm.skeleton = [1, 2, 3, 4, 5];

    // ---- view state -----------------------------------------------------------
    function refresh() {
      if (!vm.model) return;
      vm.visible = tm.visibleIds(vm.model, { focus: vm.focus, text: vm.text, kinds: vm.kinds });
      vm.columns = tm.KINDS.map(function (k) {
        return {
          kind: k, label: tm.KIND_LABEL[k],
          items: vm.model.order[k].filter(function (id) { return vm.visible[id]; })
            .map(function (id) { return vm.model.nodes[id]; }),
        };
      });
      // Once now, once after layout settles: the first paint of a cold page can land
      // after the first draw, and a board drawn against a zero-height layout has no links.
      $timeout(drawLines, 0);
      $timeout(drawLines, 300);
    }
    $scope.$watch("vm.text", refresh);
    $scope.$watchCollection("vm.kinds", refresh);

    // Links are drawn only for what is on screen, and only touching the focused
    // or hovered record when there is one, so a full board does not turn to hair.
    function drawLines() {
      var root = $window.document.querySelector("[data-testid='tpm-board']");
      if (!root || !vm.model) { vm.lines = []; return; }
      if (!ro && $window.ResizeObserver) { ro = new $window.ResizeObserver(redraw); ro.observe(root); }
      var base = root.getBoundingClientRect();
      var pos = {};
      var els = root.querySelectorAll("[data-node-id]");
      for (var i = 0; i < els.length; i++) {
        var r = els[i].getBoundingClientRect();
        // A box scrolled out of its column has no line: its end would float in space.
        var body = els[i].parentNode.getBoundingClientRect();
        if (r.top < body.top || r.bottom > body.bottom) continue;
        pos[els[i].getAttribute("data-node-id")] = {
          l: r.left - base.left, r: r.right - base.left, y: r.top - base.top + r.height / 2,
          col: els[i].getAttribute("data-kind"),
        };
      }
      var emphasis = vm.hover || vm.focus || vm.selected;
      vm.lines = vm.model.edges.filter(function (e) {
        return pos[e.a] && pos[e.b];
      }).map(function (e) {
        var a = pos[e.a], b = pos[e.b];
        if (a.l > b.l) { var t = a; a = b; b = t; }
        var hot = !!emphasis && (e.a === emphasis || e.b === emphasis);
        return { key: e.key, hot: hot, dim: !!emphasis && !hot,
                 x1: a.r, y1: a.y, x2: b.l, y2: b.y,
                 mid: (a.r + b.l) / 2 };
      });
    }
    function redraw() { $timeout(drawLines, 0); }
    var ro = null;   // watches the board once it exists (it sits behind ng-if until the load ends)
    // scroll does not bubble: capture it so a column scrolling redraws the links
    $window.document.addEventListener("scroll", redraw, true);
    $scope.$on("$destroy", function () {
      if (ro) ro.disconnect();
      angular.element($window).off("resize", redraw);
      $window.document.removeEventListener("scroll", redraw, true);
    });

    vm.curve = function (l) {
      return "M" + l.x1 + "," + l.y1 + " C" + l.mid + "," + l.y1 + " " + l.mid + "," + l.y2 + " " + l.x2 + "," + l.y2;
    };
    // The filters are the text box and the kind pills. Focus has its own "Show all".
    vm.filtersActive = function () {
      return !!(vm.text && vm.text.trim()) || tm.KINDS.some(function (k) { return vm.kinds[k] === false; });
    };
    vm.clearFilters = function () {
      vm.text = "";
      tm.KINDS.forEach(function (k) { vm.kinds[k] = true; });
    };
    vm.setHover = function (id) { vm.hover = id; drawLines(); };
    vm.select = function (id) {
      vm.selected = (vm.selected === id) ? null : id;
      if (vm.selected) loadDetail(vm.selected);
      drawLines();
    };
    // The list carries no scripts. Read the one record (cached) when its box is opened.
    vm.detail = {};            // id -> {state: loading|ready|error, fields: []}
    vm.expanded = {};          // "<id>|<field key>" -> true when shown in full
    function loadDetail(id) {
      var n = vm.model && vm.model.nodes[id];
      if (!n || (vm.detail[id] && vm.detail[id].state !== "error")) return;
      vm.detail[id] = { state: "loading", fields: [] };
      $http.get(id).then(function (r) {
        vm.detail[id] = { state: "ready", fields: tm.fieldsFor(n.kind, r.data || {}) };
      }, function () {
        vm.detail[id] = { state: "error", fields: [] };
      });
    }
    vm.detailOf = function (id) { return vm.detail[id] || { state: "loading", fields: [] }; };
    vm.isLong = function (v) { return typeof v === "string" && (v.split("\n").length > 8 || v.length > 600); };
    vm.toggle = function (id, key) { vm.expanded[id + "|" + key] = !vm.expanded[id + "|" + key]; };
    vm.isExpanded = function (id, key) { return !!vm.expanded[id + "|" + key]; };
    vm.focusOn = function (id) { vm.focus = id; vm.selected = id; loadDetail(id); refresh(); };
    vm.clearFocus = function () { vm.focus = null; refresh(); };
    vm.reload = function () { vm.notice = null; load(); };
    vm.focusNode = function () { return vm.focus && vm.model ? vm.model.nodes[vm.focus] : null; };
    vm.selectedNode = function () { return vm.selected && vm.model ? vm.model.nodes[vm.selected] : null; };
    vm.fmt = function (sec) { return tm.formatTime(sec); };
    vm.related = function (id) {
      if (!vm.model || !id) return [];
      return vm.model.adj[id].map(function (o) { return vm.model.nodes[o]; })
        .sort(function (a, b) { return a.kind === b.kind ? a.name.localeCompare(b.name) : tm.KINDS.indexOf(a.kind) - tm.KINDS.indexOf(b.kind); });
    };
    vm.kindLabel = function (k) { return tm.KIND_LABEL[k]; };
    vm.openRecord = function (node) {
      var uuid = node.id.split("/").pop();
      var mod = tm.MODULES[node.kind];
      var href = $state && $state.href ? $state.href("main.modules.view", { module: mod, id: uuid }) : null;
      if (href) $window.open(href, vm.config_newtab ? "_blank" : "_self");
    };
    vm.config_newtab = !!$scope.config.openInNewTab;

    // ---- drag and drop --------------------------------------------------------
    vm.canDrag = function (id) {
      var n = vm.model && vm.model.nodes[id];
      return !!n && tm.canDrag(n.kind);
    };
    vm.dragStart = function (id) {
      if (!vm.canDrag(id)) return;      // a template or profile has nowhere to be dropped
      vm.dragging = id; vm.dropHover = null; vm.notice = null;
    };
    vm.dragEnd = function () { vm.dragging = null; vm.dropHover = null; };
    vm.overStart = function (id) { vm.dropHover = id; };
    vm.overEnd = function (id) { if (vm.dropHover === id) vm.dropHover = null; };
    // The visual state of a box while something is held: target (could accept the
    // drop), over (the pointer is on an accepting box), refuse (pointer is on a box
    // that cannot take it), held (the box being dragged).
    vm.dropState = function (id) {
      if (!vm.dragging) return "";
      if (id === vm.dragging) return "held";
      var ok = vm.canDrop(id);
      if (vm.dropHover === id) return ok ? "over" : "refuse";
      return ok ? "target" : "";
    };
    vm.canDrop = function (targetId) {
      if (!vm.dragging || !vm.model) return false;
      return !!tm.dropPlan(vm.model, vm.dragging, targetId).op;
    };
    // A drop never writes. It opens a confirmation that says exactly what will happen;
    // only vm.confirm() performs it.
    vm.drop = function (targetId) {
      var dragId = vm.dragging;
      vm.dragging = null;
      vm.dropHover = null;
      var plan = tm.dropPlan(vm.model, dragId, targetId);
      if (plan.error) { vm.notice = { kind: "error", text: plan.error }; return; }
      vm.notice = null;
      if (plan.op === "addStep") {
        vm.pending = {
          op: plan.op, plan: plan, yes: "Add step",
          title: "Add a step to " + plan.profile.name + "?",
          detail: "Runs the \"Add Step from Action\" playbook on this profile. Pick \"" + plan.action.name +
                  "\" in the prompt that opens.",
        };
      } else if (plan.op === "link") {
        vm.pending = {
          op: plan.op, plan: plan, yes: "Link",
          title: "Link " + plan.source.name + " to " + plan.target.name + "?",
          detail: "Adds the data source " + plan.source.name + " to this " + plan.target.kind +
                  "'s data sources. Nothing is removed.",
        };
      }
    };
    vm.cancelPending = function () { vm.pending = null; };
    vm.confirm = function () {
      var pend = vm.pending;
      if (!pend || vm.busy) return;
      vm.pending = null;
      if (pend.op === "addStep") return addStep(pend.plan);
      if (pend.op === "link") return linkSource(pend.plan);
    };

    function linkSource(plan) {
      var tgt = plan.target, rec = raw[tgt.id] || {};
      var field = "ztpfMetadataSources"; // the same relation name on templates and actions
      var current = (Array.isArray(rec[field]) ? rec[field] : []).map(function (x) { return x["@id"] || x; });
      var body = {}; body[field] = current.concat([plan.source.id]);
      vm.busy = true;
      return $http.put(tgt.id, body).then(function () {
        vm.notice = { kind: "ok", text: "Linked data source " + plan.source.name + " to " + tgt.name + "." };
        vm.busy = false;
        load();
      }, function (err) {
        vm.busy = false;
        vm.notice = { kind: "error", text: "Could not link: " + ((err.data && err.data.message) || err.status) };
      });
    }

    // The playbook is a manual action on ztpf_automation_profiles: look up its
    // route and uuid, then fire it on the profile. It then asks which action to
    // add, in the platform's own prompt (answering that prompt from here is the
    // next iteration), so the notice names the action to pick.
    function addStep(plan) {
      vm.busy = true;
      return $http.post("/api/query/workflows?$limit=5", {
        logic: "AND", filters: [{ field: "name", operator: "eq", value: ADD_STEP_PLAYBOOK }],
        __selectFields: ["uuid", "name", "isActive", "steps"],
      }).then(function (r) {
        var pb = ((r.data && r.data["hydra:member"]) || [])[0];
        if (!pb) throw new Error("The playbook \"" + ADD_STEP_PLAYBOOK + "\" is not on this system.");
        var trig = (pb.steps || []).filter(function (s) { return s.arguments && s.arguments.route; })[0];
        if (!trig) throw new Error("That playbook has no manual trigger route.");
        return $http.post("/api/triggers/1/action/" + trig.arguments.route, {
          __uuid: pb.uuid, __resource: "ztpf_automation_profiles", records: [plan.profile.id],
        });
      }).then(function () {
        vm.busy = false;
        vm.notice = { kind: "info", text: "Started \"Add Step from Action\" on " + plan.profile.name +
          ". Pick the action \"" + plan.action.name + "\" in the prompt that opens." };
      }, function (err) {
        vm.busy = false;
        vm.notice = { kind: "error", text: (err && err.message) || ("Could not start the playbook: " + (err && err.status)) };
      });
    }

    load();
  }
})();
