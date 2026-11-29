import MarkdownIt from "markdown-it";
import { Schema, DOMSerializer } from "prosemirror-model";
import {
  defaultMarkdownParser, defaultMarkdownSerializer, MarkdownParser, MarkdownSerializer,
} from "prosemirror-markdown";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { baseKeymap, setBlockType, toggleMark } from "prosemirror-commands";
import { keymap } from "prosemirror-keymap";
import { liftListItem, sinkListItem, splitListItem } from "prosemirror-schema-list";

function safeLink(href) {
  if (!href || /[\u0000-\u0020\u007f]/u.test(href)) return false;
  return /^(?:https?:\/\/|mailto:|#)/iu.test(href);
}

const base = defaultMarkdownParser.schema;
const link = base.marks.link.spec;
const schema = new Schema({
  nodes: base.spec.nodes.remove("image").remove("blockquote").remove("code_block").remove("horizontal_rule")
    .update("heading", { ...base.nodes.heading.spec, content: "text*" }),
  marks: base.spec.marks.remove("code").update("link", {
    ...link,
    parseDOM: [{
      tag: "a[href]",
      getAttrs(element) {
        const href = element.getAttribute("href");
        return safeLink(href) ? { href, title: element.getAttribute("title") } : false;
      },
    }],
    toDOM(mark) {
      return safeLink(mark.attrs.href) ? ["a", mark.attrs, 0] : ["span", 0];
    },
  }),
});

const tokenizer = new MarkdownIt("commonmark", { html: false });
tokenizer.disable(["image", "blockquote", "code", "fence", "hr", "backticks"]);
tokenizer.validateLink = safeLink;
const parser = new MarkdownParser(schema, tokenizer, Object.fromEntries(
  ["paragraph", "list_item", "bullet_list", "ordered_list", "heading", "hardbreak", "em", "strong", "link"]
    .map(name => [name, defaultMarkdownParser.tokens[name]]),
));

// Protect literal HTML, heading markers and closing-parenthesis list markers.
const serializer = new MarkdownSerializer(defaultMarkdownSerializer.nodes, defaultMarkdownSerializer.marks, {
  escapeExtraCharacters: /[<>&]|(?<!\\)#|(?<=\d)\)/g,
});
const dom = DOMSerializer.fromSchema(schema);

export function parseMarkdown(markdown) {
  return parser.parse(markdown);
}

export function serializeMarkdown(doc) {
  return serializer.serialize(doc);
}

const commands = [
  ...[["Paragraph", schema.nodes.paragraph], ["Heading 1", schema.nodes.heading, { level: 1 }],
    ["Heading 2", schema.nodes.heading, { level: 2 }]].map(([label, type, attrs]) => [
    label, setBlockType(type, attrs), ({ selection }) =>
      selection.$from.parent === selection.$to.parent && selection.$from.parent.hasMarkup(type, attrs),
  ]),
  ...[["Bold", schema.marks.strong], ["Italic", schema.marks.em]].map(([label, type]) => [
    label, toggleMark(type), ({ selection, storedMarks, doc }) => selection.empty
      ? !!type.isInSet(storedMarks ?? selection.$from.marks())
      : doc.rangeHasMark(selection.from, selection.to, type),
  ]),
];

export const markdownModule = {
  label: "Text",
  create: () => ({ markdown: "" }),
  sourceLabel: "Markdown",
  validate(data) {
    if (typeof data.markdown !== "string") throw new Error("A Markdown block needs a text payload.");
  },
  readSource: data => data.markdown,
  writeSource: (data, markdown) => { data.markdown = markdown; },
  present(data) {
    return dom.serializeFragment(parseMarkdown(data.markdown).content);
  },
  mountEditor(host, data, { commit, activate, undo, redo, endTyping, refreshTools = () => {} }) {
    let markdown = data.markdown;
    let formatting = false;
    const keys = keymap({
      "Mod-b": formatKey(commands[3][1]),
      "Mod-i": formatKey(commands[4][1]),
      Enter: splitListItem(schema.nodes.list_item),
      Tab: sinkListItem(schema.nodes.list_item),
      "Shift-Tab": liftListItem(schema.nodes.list_item),
      "Mod-z": () => { undo(); return true; },
      "Shift-Mod-z": () => { redo(); return true; },
      "Mod-y": () => { redo(); return true; },
    });
    const createState = source => EditorState.create({
      doc: parseMarkdown(source), plugins: [keys, keymap(baseKeymap)],
    });
    const editor = new EditorView(host, {
      state: createState(markdown),
      attributes: { "aria-label": "Styled text", "aria-multiline": "true", role: "textbox" },
      handleDOMEvents: {
        focus: () => { activate(); return false; },
        blur: () => { endTyping(); return false; },
        beforeinput: (_view, event) => {
          if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
            event.preventDefault();
            if (event.inputType === "historyUndo") undo();
            else redo();
            return true;
          }
          return false;
        },
      },
      handleClickOn: (_view, _pos, _node, _nodePos, event) => {
        if (!event.target.closest("a")) return false;
        event.preventDefault();
        return false;
      },
      dispatchTransaction(transaction) {
        const next = editor.state.apply(transaction);
        if (transaction.docChanged) {
          const source = serializeMarkdown(next.doc);
          if (!commit(source, !formatting)) {
            editor.updateState(createState(markdown));
            return;
          }
          markdown = source;
        } else if (transaction.selectionSet) {
          endTyping();
        }
        editor.updateState(next);
        refreshTools();
      },
    });

    function formatKey(command) {
      return (state, dispatch, view) => {
        endTyping();
        formatting = true;
        try { return command(state, dispatch, view); }
        finally { formatting = false; }
      };
    }

    return {
      controls: commands.map(([label, command, selected]) => ({
        label,
        selected: () => selected(editor.state),
        run() {
          formatKey(command)(editor.state, editor.dispatch, editor);
          editor.focus();
        },
      })),
      sync(data) {
        if (data.markdown === markdown) return;
        markdown = data.markdown;
        editor.updateState(createState(markdown));
        refreshTools();
      },
      focus: () => editor.focus(),
      destroy: () => editor.destroy(),
    };
  },
};
