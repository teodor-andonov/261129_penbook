# Penbook UI and UX cycle

Make Penbook comfortable to use for everyday editing. Keep the document in view and make the next action easy to find.

## In scope

- Review the current app against the [Prototype 01 brief](PENBOOK_PROTOTYPE_01.md) and use the findings to guide the redesign.
- Redesign the interface in clean greyscale with one highlight colour and a dark theme that reverses the light and dark interface colours.
- Improve how people find tools, edit content, and move between tasks. Design the board and sheet workflow first.

See the [Prototype 01 audit](261129_prototype_01_audit.md) for test results and design findings.

## Proposed direction

Give the document most of the space. Put file and save actions in one predictable place. Show editing tools near the work and show detailed properties when they are needed.

Start with the Field station moodboard. Walk through adding a photo, placing and resizing it, editing the nearby Material notes, and undoing those changes. Use the architectural sheet to check that the same controls let you reach covered blocks through the hierarchy and adjust their grid position. Use the workshop note and paged notebook later to check how the design feels when writing continuously.

### How to edit a selected block

The current app has a document-wide choice between Composition and Content. The [agreed architecture](PENBOOK_ARCHITECTURE.md#61-two-persistent-editing-modes) calls for a persistent mode so people can write across blocks without repeatedly entering an editor.

For boards and sheets, consider one workspace with editing on the selected block. Click a block to select it. For a text block, use Edit text, double-click, or press Enter to edit in place. Escape returns focus to the same selected block. Keep the hierarchy and properties available, with actions that fit the selection. Freeform blocks can be dragged and resized. Grid blocks still follow the sheet's grid.

This proposal would change how board and sheet editing starts. Keep a direct writing path for notes and notebooks as a design constraint. The current persistent modes remain a candidate if frequent edits across multiple blocks are more important on boards and sheets too.

## Open questions

- For boards and sheets, should opening a block's editor be a local action, or should a persistent Content mode make every text block ready for typing?
- Should dark mode change the paper where you work, as well as the controls? How should the app indicate the saved appearance?
