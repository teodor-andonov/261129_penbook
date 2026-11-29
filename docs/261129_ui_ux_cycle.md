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

## Proposed direction

Give the document most of the space. Put file and save actions in one predictable place. Show editing tools near the work and show detailed properties when they are needed.

Start with the Field station moodboard. Walk through adding a photo, placing and resizing it, editing the nearby Material notes, and undoing those changes. Use the architectural sheet to check that the same controls let you reach covered blocks through the hierarchy and adjust their grid position. Use the workshop note and paged notebook later to check how the design feels when writing continuously.

### Dark appearance

Consider two ways to use dark mode in the editor. Dark tools with the document's original paper make it easy to judge the sheet as it will appear when shared. Dark tools and dark paper reduce glare across the workspace. In the second option, the default paper and automatic text colour would follow the theme. Photos, SVGs, authored colours and saved HTML would keep their own appearance.

## Open questions

- Should dark mode turn the default editing paper dark as well, or should it keep the document's original paper visible?
