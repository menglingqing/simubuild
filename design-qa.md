# Design QA

final result: passed

## Source Visual Truth

- Expanded reference intent: user-provided Lev8-style sidebar screenshot and generated PLM new consultation reference.
- Collapsed reference intent: generated PLM collapsed-state reference, with the additional user constraint that the collapsed state has no expand/collapse button and clicking the top-left logo expands.

## Implementation Evidence

- Viewport: `1680x945`
- Expanded implementation screenshot: `frontend/plm-new-consultation-expanded.png`
- Collapsed implementation screenshot: `frontend/plm-new-consultation-collapsed.png`
- Route: `http://127.0.0.1:5175/`
- Collapsed route for capture: `http://127.0.0.1:5175/?nav=collapsed`

## Adversarial Findings From Previous Pass

- [P1] Text glyphs were pretending to be icons.
  Location: sidebar nav, prompt tools, service chips, quick-action cards.
  Evidence: previous implementation used characters such as `⌂`, `↗`, `♧`, `◈`, and `↑`, which made the UI feel like a mock rather than a product.
  Fix made: installed `lucide-react` and replaced navigation, prompt tools, service chips, quick-action cards, notification, send, collapse, and menu icons with consistent line icons.

- [P1] Collapsed navigation lacked the product affordance quality of the reference.
  Location: collapsed sidebar.
  Evidence: icon-only rail existed, but icon styling and feedback were too symbolic and did not explain hidden labels.
  Fix made: added real icons, active rail indicator, hover tooltips, and preserved the top-left logo as the only expand trigger.

- [P2] Visible controls were too static.
  Location: top-right user cluster and quick-action cards.
  Evidence: user menu had no open state, quick cards were mostly decorative.
  Fix made: added user dropdown interaction, rotating chevron state, and quick-action cards that populate the prompt with the corresponding consultation intent.

- [P2] Prompt tool actions lacked clear semantics.
  Location: prompt input lower-left toolbar.
  Evidence: symbol buttons did not communicate attachment, mention, skill, or share clearly.
  Fix made: replaced with `Paperclip`, `AtSign`, `SquarePen`, and `Share2`; added accessible labels and hover tooltips.

## Adversarial Findings From 2026-07-02 Follow-up

- [P1] Background image could disappear on the user's active dev port.
  Location: new consultation page background.
  Evidence: user screenshot showed a broken image icon at the top-left of the content area.
  Fix made: moved the background into `src/assets` and imported it through Vite bundling instead of relying on a public URL path.

- [P1] First entry state incorrectly communicated "顾客证据库" instead of "新建会话".
  Location: left sidebar active state.
  Evidence: `/` was mapped to the customer evidence nav item, so the highlighted state contradicted the actual page.
  Fix made: removed the customer evidence nav entry and made the new session button the active entry on `/`.

- [P1] The generic nav group from the close-up reference was not supposed to be in this page.
  Location: left sidebar primary navigation.
  Evidence: screenshot callout showed "首页 / 对话 / 收件箱 / 任务 / 动态" and the user requested deletion.
  Fix made: removed the full primary navigation group from this page shell.

- [P2] Left-bottom notification icon was visual noise.
  Location: sidebar footer.
  Evidence: user explicitly requested removal.
  Fix made: removed the sidebar footer notification control.

- [P2] Top-right interaction was too heavy and bundled notification with the user menu.
  Location: page top-right.
  Evidence: user noted interaction mismatch.
  Fix made: removed the top-right notification button and simplified the control to a user/avatar dropdown only.

## Required Fidelity Surfaces

- Fonts and typography: hierarchy, sizes, and tracking remain aligned with the reference direction. No blocking text overflow observed in desktop capture.
- Spacing and layout rhythm: sidebar width, prompt card center alignment, chips, prompt input, and quick cards maintain the generated reference structure.
- Colors and visual tokens: warm ivory, graphite, pale yellow active state, and olive send action remain consistent.
- Image quality and asset fidelity: hero background uses a generated fashion studio image asset rather than CSS filler.
- Copy and content: user-facing Lev8 references are removed; PLM appears in product copy and prompt placeholder.

## Patches Made Since Previous QA

- Added `lucide-react`.
- Replaced text glyph icon system with line icons.
- Added collapsed sidebar hover tooltips.
- Added top-right user menu interaction.
- Added quick-action click behavior.
- Imported the background image through Vite from `src/assets`.
- Removed generic sidebar nav items and the customer evidence nav item.
- Removed sidebar footer notification and simplified the top-right user menu.
- Updated screenshots for expanded and collapsed states.

## Final Result

No actionable P0/P1/P2 findings remain for the requested scope. Remaining polish is production icon-set alignment if PLM later defines a proprietary icon library.
