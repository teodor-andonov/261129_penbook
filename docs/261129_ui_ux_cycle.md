# Penbook UI and UX cycle

Make Penbook comfortable to use for everyday editing. Keep the document in view and make the next action easy to find.

## In scope

- Review the current app against the [Prototype 01 brief](PENBOOK_PROTOTYPE_01.md) and use the findings to guide the redesign.
- Redesign the interface in clean greyscale with one highlight colour and a dark theme that reverses the light and dark interface colours.
- Improve how people find tools, edit content, and move between tasks. Design the board and sheet workflow first.

See the [Prototype 01 audit](261129_prototype_01_audit.md) for test results and design findings.

## Editing modes

Keep persistent Content and Composition modes on boards and sheets. In Content, click directly into successive text blocks to type and show the selected block's content tools. In Composition, click to select a block, move and resize freeform blocks, and use grid controls on sheets. Keep the current mode easy to see and switch.

When switching modes, the proposed behaviour is to keep the current block, page and zoom in view. Treat editing focus and block selection as separate so the app can return to the same block without losing the user's place.

## Appearance

Use greyscale with one accent colour. Dark mode applies to the controls and to the default editing paper and text. It is a viewing preference in the editor. Authored colours, photos and SVGs retain their appearance, and Preview and saved HTML use the authored appearance.

| Surface | Light editing | Dark editing | Preview and saved HTML |
| --- | --- | --- | --- |
| Default paper and text | Light paper, dark text | Dark paper, light text | Document appearance |
| Authored colours, photos and SVGs | Document appearance | Document appearance | Document appearance |

## Proposed direction

Give the document most of the space. Put file and save actions in one predictable place. Show editing tools near the work and show detailed properties when they are needed.

Start with the Field station moodboard. Walk through adding a photo, placing and resizing it, editing the nearby Material notes, and undoing those changes. Use the architectural sheet to check that the same controls let you reach covered blocks through the hierarchy and adjust their grid position. Use the workshop note and paged notebook later to check how the design feels when writing continuously.

### Board and sheet panels

On the architectural sheet, select the image beneath the transparent annotation through the block tree and change its grid span in Properties. The current app stacks both in one sidebar. This pushes the properties lower as the tree grows.

Consider either a block tree on the left and selected block properties on the right, or one sidebar with Blocks and Properties tabs. Separate panels let you see and use both parts of the task at once. Tabs reserve more width for the sheet. Keep the selection and its focus in sync across the board, tree and inspector. Put frequent actions such as Add block and Duplicate in the composition toolbar so either panel arrangement can support them.

## Open questions

- Should the block tree and Properties have separate collapsible panels, or share one tabbed sidebar?
