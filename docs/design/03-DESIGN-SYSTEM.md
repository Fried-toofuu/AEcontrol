# 03 — Design system

Status: provisional seed, NOT measured Wootility specification. Replace values after G0 evidence and G2 human approval. Design goal: industrial minimalism, keyboard first, dense but readable, consistent controls. Original branding, no Wooting assets or direct CSS copy.

## Visual language
Neutral charcoal canvas, restrained panel contrast, warm accent for primary actions, distinct configurable selection/metric colors, clear success/warning/error states. Use flat surfaces, thin borders, modest 4–8 px radii, no decorative gradients/glows except actual RGB visualization and existing user themes. Maintain Inter and Tabler Icons (existing dependencies). Icons with labels for primary navigation. Visual design must still work without color.

Use semantic variables, not hard-coded per-page colors. Starting map: `--bg-0` canvas, `--bg-1` sidebar/keyboard well, `--bg-2` card, `--bg-3` raised/hover, `--bg-4` pressed; `--fg-1..4` text; `--line-*` borders; `--acc` primary; `--ok`, `--warn`, `--danger` statuses; preserve existing metric, keycap, accent-derived and theme variables. Actual upstream token inventory is mandatory before changes. Do not replace existing accent logic or theme storage; any proposed new default needs owner approval and must not overwrite saved preferences. Maintain wallpapers, theme picker, auto theme and all currently supported theme variations.

## Layout targets (provisional)
| Element | Seed | Behavior |
|---|---|---|
| Sidebar | 232 px / 64 px compact | Sticky shell, independently scrollable nav; labels, tooltip on collapse |
| Topbar | 56 px | Active device/profile, title and truthful sync status, undo/redo |
| Main | 24 px padding, 16–24 px gaps | Single main scroll region; keyboard prominent |
| Keyboard well | Full available workspace width | Use upstream physical geometry and fitting, no clipped keys |
| Control panels | 16–20 px padding | 2–3 columns on wide screens, stack on narrow widths |
| Typography | 13–14 px body, 20–24 px section title | tabular numeric values, clear mm/Hz units |
| Controls | 32–36 px typical desktop height | Visible focus and adequate pointer target; touch alternatives |
| Animation | 120–180 ms | Reduced-motion support, no delayed device feedback |

At 1440×900 and 1280×820 keep main controls discoverable without excessive scrolling. At 960×640 retain functional compact shell; below minimum desktop window width preserve existing web behavior and generic board narrow scrolling. Test actual text fit in VI/EN and long device/profile names. Do not impose arbitrary fixed pixel geometry on key layout. Preserve native zoom.

## Component states and responsibilities
| Component | Required variants / states |
|---|---|
| Button/IconButton | primary/secondary/ghost/destructive; hover, focus-visible, pressed, disabled, busy; accessible name |
| Card | section heading, description, controls, optional status; collapsed only if existing behavior permits |
| Slider/NumberField | exact device bounds and precision; mixed, disabled, keyboard step, invalid, drag feedback; number input remains available |
| Switch/Segmented/Tabs | on/off/mixed, disabled reason, focus, selected; labels and ARIA reflect state |
| Keycap | default, hovered, focused, selected, pressed, disabled, live LED, calibrated warning, mixed metric, error flash; combine states without losing meaning |
| ProfileSelect | active, selectable, loading, pending flush, failure; no new slot |
| Dialog/Popover/Tooltip | focus management, Escape and dismissal, error/confirmation, viewport fitting |
| Toast/Sync indicator | saved, pending, writing, failure + retry; not fake local success |
| Empty/loading | explain why no content, skeleton only while loading, no accidental edits |

Key visual roles: selection ring distinct from focus ring; live RGB color distinct from selection and metric heatmap; use textual legend and accessible label; no reliance on color alone. Preserve multi-line sublabels and badges from Keycap. Prefer clear hierarchy over decoration. Use tabular numbers and show actual precision from store.

## Fidelity rubric (G2, 0–4 each)
1. Shell hierarchy and proportion; 2. keyboard prominence and legibility; 3. control density/hierarchy; 4. selection/profile interaction clarity; 5. feedback/accessibility; 6. original AE64 identity and complete behavior. Score 0 missing, 1 weak, 2 acceptable, 3 close/strong, 4 excellent and evidence-backed. Target at least 3 for each category and ≥20/24, with owner visual review; no pixel-match claim and no automated image similarity percentage. Functional/safety gates are separate non-negotiable checks.
