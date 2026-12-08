# ztpTemplateMap

FortiSOAR widget for the ZTP Flow 2 template map: sources, templates, actions and profiles on one board.

- Profile, action, template and data source columns, in an order the user can change (kept per browser).
- Focus a card to see its links (click it; Ctrl/Cmd+click several cards, the focus is the union of their chains and applies when the key is released); a card's details open from the card.
- Drag to link a template to an action, or drag to add a step.
- A pinned Steps column always sits next to Profiles on the side facing Actions; with nothing focused it shows one "N steps" box per profile that expands on click, and while steps are on screen the profile-to-action link is drawn through the step. Each step box shows the step number and name, and Details shows the step arguments. The header shows the version (toggleable in the widget config).

## Layout

- `widget/` the widget (`info.json`, view and edit templates and controllers, `widgetAssets/js/tplMap.js`).
- `tests/` jest unit tests for the model and the view controller.

## Test

```
npm install
npm test
```

CI runs the same two commands (`.github/workflows/ci.yml`); the `test` check gates promotion to main.
