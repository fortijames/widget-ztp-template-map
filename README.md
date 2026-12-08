# ztpTemplateMap

FortiSOAR widget for the ZTP Flow 2 template map: sources, templates, actions and profiles on one board.

- Profile, action, template and data source columns, in an order the user can change (kept per browser).
- Focus a card to see its links (click or Ctrl/Cmd+click the card); a card's details open from the card.
- Drag to link a template to an action, or drag to add a step.

## Layout

- `widget/` the widget (`info.json`, view and edit templates and controllers, `widgetAssets/js/tplMap.js`).
- `tests/` jest unit tests for the model and the view controller.

## Test

```
npm install
npm test
```

CI runs the same two commands (`.github/workflows/ci.yml`); the `test` check gates promotion to main.
