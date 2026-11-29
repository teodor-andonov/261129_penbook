# Penbook UI and UX cycle

Make Penbook comfortable to use for everyday editing. Start with arranging a board or sheet. Keep the document in view and make the next action easy to find.

## In scope

- Redesign the desktop editor around the document, with clear editing modes, a place for file actions, and visible commands for the current task.
- Use clean greyscale with one accent colour and a dark app theme. The document follows its own settings in either theme.
- Design the board and sheet workflow first. Use the workshop note and the paged notebook to check that the shared interface also supports continuous writing and page navigation.

The [Prototype 01 audit](261129_prototype_01_audit.md) records the baseline and the [acceptance brief](PENBOOK_PROTOTYPE_01.md#11-acceptance-and-verification) defines the existing workflows to preserve.

## Editing modes

Keep persistent Content and Composition modes on boards and sheets. In Content, click directly into successive text blocks to type and show the selected block's content tools. In Composition, click to select a block, move and resize freeform blocks, and use grid controls on sheets. Keep the current mode easy to see and switch.

When switching modes, the proposed behaviour is to keep the current block, page and zoom in view. Treat editing focus and block selection as separate so the app can return to the same block without losing the user's place.

## Appearance

Use greyscale with one accent colour. Light and dark themes change the app controls, panels and the area around the document. The document follows its own appearance settings while editing, in Preview, and in saved HTML. A sheet with white paper stays white in a dark app, and a sheet with dark paper stays dark in a light app.

| Surface | Light app | Dark app | Preview and saved HTML |
| --- | --- | --- | --- |
| App controls and surrounding workspace | Light greys | Dark greys | Preview uses the app theme around the document |
| Paper, text, colours, photos and SVGs | Document settings and defaults | Document settings and defaults | Document settings and defaults |

## Workspace layout

Place **Blocks** on the left and **Properties** on the right, with the document between them. Let the user collapse either panel independently. The block tree still provides access to nested or covered blocks, and Properties shows the selected block's relevant fields. Selecting a block from the tree or document updates both panels.

```text
[ Blocks ] [                    Document                    ] [ Properties ]
```

## Proposed work

1. **Build the workspace around the document.** Put file and save actions in one place, label Content and Composition together, and give zoom and page controls a consistent location. Add independently collapsible panels and the light and dark app colours. Check the layout on a typical laptop viewport with both panels open and with each one collapsed.
2. **Make the common board and sheet actions easy to find.** Put Add block and other common actions in the Composition toolbar. Show formatting or media actions when relevant in Content. Keep the selected block, camera and keyboard focus coherent when switching modes or editing properties. Use shared actions for shortcuts, the toolbar and command search. Walk through placing a photo and editing the neighbouring caption on the moodboard, then use Blocks to select a covered image and change its grid span on the architectural sheet.
3. **Check the rest of the editor.** Write and format a workshop note, add a notebook page, and navigate away and back without losing the place. Check that open, save, save as, undo and redo still work in the new interface. Rerun the existing model and browser workflows, including offline loading. Compare Edit, Preview, and saved HTML in both themes using a light sheet and a sheet with a custom background.

The shell owns theme, panel visibility, focus and tool placement. Keep document rendering, layout rules, undo history and file handling on their existing paths. The plan uses the current document appearance settings and defaults.

## Ready to review

A first usability pass succeeds when someone can complete the moodboard and sheet walkthroughs without instructions, find the current mode at a glance, and keep their place when changing modes or collapsing a panel. Use the note and notebook to look for regressions in writing.

No open design choices are required to review the brief. Exact colours, spacing and panel widths can be chosen while implementing and checked against the greyscale direction.
