# 05 — Interaction and state specification

## Core flows
| Flow | Expected sequence | Failure / cancel |
|---|---|---|
| F01 Demo | connect screen -> choose Pro demo -> overview -> configure | clear DEMO label; no WebHID permission or hardware packets |
| F02 Select/edit | click key(s) -> scope indicated -> edit control -> current store applies -> sync queues -> writes/verifies -> saved | mixed stays explicit; invalid rejected/clamped upstream; failure shows existing retry |
| F03 Profile switch | choose profile -> existing flush/guard -> switch -> reload/refresh -> active slot updated | if flush fails retain correct active profile and existing error flow |
| F04 History | existing Ctrl+Z/Y or button -> history action -> same sync path | no cross-profile history, no undo during protected operations if upstream forbids |
| F05 Navigation | move to other workspace -> stop page-local pollers/handlers -> new route | preserve existing leave gates, no new incidental writes, hash history works |
| F06 Disconnect | device lost -> existing state/guards -> status not saved -> reconnect path | do not allow stale controls to target wrong device/profile |
| F07 Keymap/RGB | choose keys/layer/area -> use existing picker/editor -> verified sync | unsupported/blocked codes and invalid values remain rejected |
| F08 Calibration/firmware | enter existing guarded flow -> explicit action -> existing state machine | interruption/leave/cancel handled only by original safeguards; mock only in autonomous QA |

## Selection contract
Use `stores/selection.ts` and `KeyboardView.vue`; no independent selection model. Preserve actual upstream click, Ctrl/Shift, drag-box, Esc, shortcuts, focus roving and touch behavior. Clearly show selected count and scope; no selection vs all-selection semantics must be verified for each page, not guessed. Hover never changes selection or hardware. Pressed/live data is separate from selected. For multi-key values, use existing equality/mixed/range behavior; never represent mixed as 0 or auto-unify. Show unknown separately from zero. Preserve grouping across navigation only if original behavior does so. Preserve focus and scroller reveal logic, generic touch overflow and no accidental page scroll.

## Sync presentation contract
State derives from existing sync store. Pending means scheduled not confirmed; writing means in flight; saved means existing verification complete; failure means retry/error details. Never fake confirmation, introduce manual-save semantics or change 350ms debounce. Preserve error retry and existing profile flush. Firmware state takes priority where existing UI does. Do not derive saved solely from elapsed time. Avoid re-rendering on every raw sample when not needed.

## Accessibility and feedback
Keyboard-only navigation, meaningful accessible names, visible focus independent from selection, logical tab order, no keyboard trap. Retain Escape for existing close/cancel/clear context; do not steal typing field shortcuts. Dialog focus restoration and focus trap; use native semantics or existing roving focus. Status text not color only, aria-live for important changes without announcing every slider tick. Contrast target WCAG 2.2 AA (4.5:1 normal text, 3:1 large text and meaningful UI/focus where applicable); verify default dark/light and representative custom accents. Labels fit VI/EN; tooltips supplemental, not sole explanation. Honor reduced motion, no essential info conveyed through animation. Avoid destructive actions placed adjacent to frequent controls without existing confirmation. Preserve touch and numeric alternatives to drag-only controls.

## Interaction review script
At 1440×900 and 960×640: demo Pro -> select WASD -> observe mixed if available -> edit with mouse and keyboard -> verify state -> undo -> switch profile -> return -> disconnect/reconnect in mock. Repeat representative flow Max and generic view mode. Check back/forward, deep link, stale cache, long strings, dialog cancellation, resizing, zoom and scroll. Record actual outcomes and fixture test mapping; never perform this on attached hardware in autonomous work.
