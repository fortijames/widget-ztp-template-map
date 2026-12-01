/* Copyright start
   MIT License
   Copyright (c) 2026 Dylan Spille
   Copyright end */
// Pure model for the ZTPF Template Map: no Angular, no DOM, no HTTP, so jest
// can exercise every rule. Loaded via <script> as window.tplMap (and via
// require() in tests).
//
// Node kinds, left to right on the board:
//   source   ztpf_metadata_sources        (data sources)
//   template ztpf_templates
//   action   ztpf_automation_actions
//   profile  ztpf_automation_profiles
// Edges (undirected for focus purposes):
//   source-template, source-action, template-action  (relation fields on the records)
//   action-profile                                   (a profile step that names the action)
// Usage = device steps (ztpf_device_automation_steps) per action (an aggregate). A template
// or data source has no steps of its own: its usage is the sum over the actions
// that use it, and its first/last are the earliest/latest of those actions'.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.tplMap = factory();
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";

  var MODULES = {
    source: "ztpf_metadata_sources",
    template: "ztpf_templates",
    action: "ztpf_automation_actions",
    profile: "ztpf_automation_profiles",
  };
  var KINDS = ["source", "template", "action", "profile"];
  var KIND_LABEL = { source: "Data sources", template: "Templates", action: "Actions", profile: "Profiles" };

  function iriOf(v) {
    if (!v) return null;
    if (typeof v === "string") return v;
    return v["@id"] || null;
  }
  function asList(v) {
    if (v == null) return [];
    return Array.isArray(v) ? v : [v];
  }
  function picklist(v) {
    if (!v) return "";
    return typeof v === "string" ? v : (v.itemValue || "");
  }
  function nonEmpty(s) { return typeof s === "string" && s.trim() !== ""; }

  // Every node has: id (the record IRI), kind, name, fields[] (the "important
  // fields", each {key,label,value,long}), usage {count,first,last}, tags.
  function field(key, label, value, long) {
    return { key: key, label: label, value: value, long: !!long };
  }
  function present(fields) {
    return fields.filter(function (f) {
      var v = f.value;
      if (v == null) return false;
      if (typeof v === "string") return nonEmpty(v) && v.trim() !== "<p></p>";
      if (typeof v === "object") return Object.keys(v).length > 0;
      return true;
    });
  }
  function asText(v) {
    if (v == null) return "";
    return typeof v === "string" ? v : JSON.stringify(v, null, 2);
  }

  function sourceNode(r) {
    return {
      id: iriOf(r), kind: "source", name: r.name || "(unnamed)",
      subtitle: r.datakey ? "data." + r.datakey : picklist(r.type),
      tags: r.recordTags || [],
      fields: present([
        field("type", "Type", picklist(r.type)),
        field("datakey", "Data key", r.datakey),
        field("script", "Script", asText(r.script), true),
        field("exampleOutput", "Example output", asText(r.exampleOutput), true),
        field("inputParameters", "Input parameters", asText(r.inputParameters), true),
      ]),
    };
  }
  function templateNode(r) {
    return {
      id: iriOf(r), kind: "template", name: r.name || "(unnamed)",
      subtitle: picklist(r.outputType),
      tags: r.recordTags || [],
      fields: present([
        field("script", "Script payload", asText(r.script), true),
        field("exampleOutputText", "Example output", asText(r.exampleOutputText), true),
        field("exampleOutputTextMarkdown", "Example output (markdown)", asText(r.exampleOutputTextMarkdown), true),
        field("exampleOutputJSON", "Example output (JSON)", asText(r.exampleOutputJSON), true),
        field("exampleJinjaVars", "Test data", asText(r.exampleJinjaVars), true),
        field("inputParameters", "Input parameters", asText(r.inputParameters), true),
      ]),
    };
  }
  function actionNode(r) {
    var cat = picklist(r.category), typ = picklist(r.type);
    return {
      id: iriOf(r), kind: "action", name: r.name || "(unnamed)",
      subtitle: [cat, typ].filter(nonEmpty).join(" / "),
      tags: r.recordTags || [],
      fields: present([
        field("script", "Script payload", asText(r.script), true),
        field("outputTemplateText", "Output template", asText(r.outputTemplateText), true),
        field("outputTemplateMarkdown", "Output template (markdown)", asText(r.outputTemplateMarkdown), true),
        field("outputTemplateJSON", "Output template (JSON)", asText(r.outputTemplateJSON), true),
        field("outputStatusTemplate", "Status template", asText(r.outputStatusTemplate), true),
        field("exampleJinjaVars", "Test data", asText(r.exampleJinjaVars), true),
        field("inputParameters", "Input parameters", asText(r.inputParameters), true),
        field("configParameters", "Config parameters", asText(r.configParameters), true),
      ]),
    };
  }
  function profileNode(r) {
    return {
      id: iriOf(r), kind: "profile", name: r.name || "(unnamed)",
      subtitle: "", tags: r.recordTags || [],
      fields: present([field("description", "Description", asText(r.description), true)]),
    };
  }
  var BUILDERS = { source: sourceNode, template: templateNode, action: actionNode, profile: profileNode };

  var MODULE_IRI = { action: "/api/3/ztpf_automation_actions/" };

  // Epoch seconds from an epoch number or the aggregate's "YYYY-MM-DD HH:MM:SS"
  // (read as UTC); null for blank or unparseable.
  function ts(v) {
    if (v == null || v === "") return null;
    var n = Number(v);
    if (isFinite(n)) return n > 0 ? n : null;
    var ms = Date.parse(String(v).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? "" : "Z"));
    return isNaN(ms) ? null : Math.floor(ms / 1000);
  }

  // raw = { sources, templates, actions, profiles, profileSteps, usage }
  function build(raw) {
    raw = raw || {};
    var nodes = {};
    var order = { source: [], template: [], action: [], profile: [] };
    KINDS.forEach(function (kind) {
      var key = { source: "sources", template: "templates", action: "actions", profile: "profiles" }[kind];
      asList(raw[key]).forEach(function (r) {
        var n = BUILDERS[kind](r);
        if (!n.id) return;
        n.uses = { count: 0, first: null, last: null };
        n.profileCount = 0;
        nodes[n.id] = n;
        order[kind].push(n.id);
      });
    });

    var edgeSet = {}, edges = [];
    function link(a, b) {
      if (!a || !b || a === b || !nodes[a] || !nodes[b]) return;
      var k = a < b ? a + "|" + b : b + "|" + a;
      if (edgeSet[k]) return;
      edgeSet[k] = true;
      edges.push({ a: a, b: b, key: k });
    }

    asList(raw.sources).forEach(function (r) {
      asList(r.ztpfTemplates).forEach(function (t) { link(iriOf(r), iriOf(t)); });
      asList(r.ztpfAutomationActions).forEach(function (a) { link(iriOf(r), iriOf(a)); });
    });
    asList(raw.templates).forEach(function (r) {
      asList(r.ztpfMetadataSources).forEach(function (s) { link(iriOf(r), iriOf(s)); });
      asList(r.ztpfAutomationActions).forEach(function (a) { link(iriOf(r), iriOf(a)); });
    });
    asList(raw.actions).forEach(function (r) {
      asList(r.ztpfMetadataSources).forEach(function (s) { link(iriOf(r), iriOf(s)); });
      asList(r.ztpfTemplates).forEach(function (t) { link(iriOf(r), iriOf(t)); });
    });
    asList(raw.profileSteps).forEach(function (st) {
      link(iriOf(st.ztpfAutomationActions), iriOf(st.ztpfAutomationProfiles));
    });

    // Usage: one aggregate row per action, {action: <uuid>, n, first, last}
    // (POST /api/query/ztpf_device_automation_steps, groupby the action uuid).
    asList(raw.usage).forEach(function (row) {
      var a = nodes[MODULE_IRI.action + row.action];
      if (!a) return;
      a.uses.count += Number(row.n) || 0;
      var f = ts(row.first), l = ts(row.last);
      if (f && (a.uses.first == null || f < a.uses.first)) a.uses.first = f;
      if (l && (a.uses.last == null || l > a.uses.last)) a.uses.last = l;
    });

    var adj = {};
    Object.keys(nodes).forEach(function (id) { adj[id] = []; });
    edges.forEach(function (e) { adj[e.a].push(e.b); adj[e.b].push(e.a); });

    // Roll usage up to templates and sources through the actions that use them,
    // and count the profiles that carry each action.
    Object.keys(nodes).forEach(function (id) {
      var n = nodes[id];
      if (n.kind === "action") {
        n.profileCount = adj[id].filter(function (o) { return nodes[o].kind === "profile"; }).length;
      } else if (n.kind === "template" || n.kind === "source") {
        // A source reaches actions both directly and through its templates.
        var seen = {};
        var via = adj[id].slice();
        if (n.kind === "source") {
          adj[id].forEach(function (o) {
            if (nodes[o].kind === "template") adj[o].forEach(function (x) { via.push(x); });
          });
        }
        via.forEach(function (o) {
          if (nodes[o].kind !== "action" || seen[o]) return;
          seen[o] = true;
          var u = nodes[o].uses;
          n.uses.count += u.count;
          if (u.first != null && (n.uses.first == null || u.first < n.uses.first)) n.uses.first = u.first;
          if (u.last != null && (n.uses.last == null || u.last > n.uses.last)) n.uses.last = u.last;
        });
        n.actionCount = Object.keys(seen).length;
      }
    });

    return { nodes: nodes, order: order, edges: edges, adj: adj };
  }

  // Focus on one record: its whole chain along the pipeline, not just its direct links.
  //   data sources -> templates -> actions -> profiles
  // From the focused record, walk DOWNSTREAM (toward data sources: what it uses) and UPSTREAM
  // (toward profiles: what uses it), each step to a strictly different rank in the same direction,
  // to the end. It never turns sideways or back, so it does not fan out through siblings: focusing
  // a profile shows its actions, their templates and those templates' data sources, but not the
  // other templates that happen to share one of those data sources.
  var RANK = { source: 0, template: 1, action: 2, profile: 3 };
  function focusSet(model, id) {
    if (!id || !model.nodes[id]) return null;
    var set = {};
    set[id] = true;
    [-1, 1].forEach(function (dir) {
      var seen = {}, stack = [id];
      seen[id] = true;
      while (stack.length) {
        var x = stack.pop();
        model.adj[x].forEach(function (o) {
          if (seen[o]) return;
          var step = RANK[model.nodes[o].kind] - RANK[model.nodes[x].kind];
          if (step * dir <= 0) return;           // wrong direction (or same rank): stop here
          seen[o] = true; set[o] = true; stack.push(o);
        });
      }
    });
    return set;
  }

  // Which boxes show. focus (id|null), text filter, and which kinds are on.
  function visibleIds(model, opts) {
    opts = opts || {};
    var q = (opts.text || "").trim().toLowerCase();
    var focus = focusSet(model, opts.focus);
    var kinds = opts.kinds || {};
    var out = {};
    Object.keys(model.nodes).forEach(function (id) {
      var n = model.nodes[id];
      if (kinds[n.kind] === false) return;
      if (focus && !focus[id]) return;
      if (q && !(n.name.toLowerCase().indexOf(q) >= 0 ||
                 (n.subtitle || "").toLowerCase().indexOf(q) >= 0 ||
                 n.tags.join(" ").toLowerCase().indexOf(q) >= 0)) {
        // A focused neighbour stays visible even when the text misses it.
        if (!(focus && id === opts.focus)) return;
      }
      out[id] = true;
    });
    return out;
  }

  // Only a record that can be dropped on something is draggable: a data source (onto a template
  // or action) and an action (onto a profile). Templates and profiles have nowhere to go.
  var DRAGGABLE = { source: true, action: true };
  function canDrag(kind) { return !!DRAGGABLE[kind]; }

  // What a drop means. Returns {op, ...} or {error}.
  //   action  -> profile : run the "Add Step from Action" playbook on the profile
  //   source  -> template|action : add the source to that record's relation
  function dropPlan(model, dragId, targetId) {
    var d = model.nodes[dragId], t = model.nodes[targetId];
    if (!d || !t) return { error: "Unknown record." };
    if (dragId === targetId) return { error: "Drop it on a different record." };
    if (d.kind === "action" && t.kind === "profile") {
      return { op: "addStep", action: d, profile: t };
    }
    if (d.kind === "source" && (t.kind === "template" || t.kind === "action")) {
      if (model.adj[dragId].indexOf(targetId) >= 0) {
        return { error: d.name + " is already related to " + t.name + "." };
      }
      return { op: "link", source: d, target: t };
    }
    return { error: "Drag an action onto a profile, or a data source onto a template or action." };
  }

  function formatTime(sec) {
    if (!sec) return "never";
    var d = new Date(sec * 1000);
    var p = function (n) { return n < 10 ? "0" + n : "" + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  return {
    MODULES: MODULES, KINDS: KINDS, KIND_LABEL: KIND_LABEL,
    canDrag: canDrag,
    build: build, focusSet: focusSet, visibleIds: visibleIds,
    dropPlan: dropPlan, formatTime: formatTime, iriOf: iriOf, toSeconds: ts,
    fieldsFor: function (kind, rec) { return BUILDERS[kind](rec || {}).fields; },
  };
});
