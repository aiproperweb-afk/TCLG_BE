/**
 * Server-side validation of a Puck document. Only the block types, fields, slots
 * and values listed here can be stored, so the public site never renders data that
 * has not passed these rules. Mirrors `src/components/cms/public-config.tsx` in the
 * frontend: any new block or prop goes into both, and the backend is deployed first.
 */
import sanitizeHtml from "sanitize-html";
import { z } from "zod";
import {
  ICON_NAMES,
  MEDIA_REF_PATTERN,
  assetSchema,
  elementStylesSchema,
  isAssetRef,
  isSafeUrl,
  styleSetSchema,
  urlSchema,
} from "./cmsValues.schema.js";

export const DOCUMENT_LIMITS = Object.freeze({
  bytes: 900 * 1024,
  nodes: 600,
  depth: 8,
  contentDepth: 12,
  contentArray: 500,
  text: 10_000,
  richText: 30_000,
});

const shortText = z.string().max(300);
const longText = z.string().max(DOCUMENT_LIMITS.text);
const style = styleSetSchema.optional();

const container = (props = {}) => ({ props: { style, ...props }, slots: ["content"] });
const leaf = (props = {}) => ({ props: { style, ...props }, slots: [] });

/** Every block an editor can place, with the only props it may carry. */
export const BLOCKS = Object.freeze({
  // Layout
  Section: container({
    tone: z.enum(["white", "sand", "mist", "plum", "night", "brand"]).optional(),
    width: z.enum(["container", "wide", "narrow", "full"]).optional(),
    anchor: z
      .string()
      .max(60)
      .regex(/^([A-Za-z][A-Za-z0-9_-]*)?$/, "Anchor may use letters, numbers, - and _")
      .optional(),
  }),
  Grid: container(),
  Flex: container({
    direction: z.enum(["row", "column"]).optional(),
    align: z.enum(["stretch", "flex-start", "center", "flex-end"]).optional(),
    justify: z.enum(["flex-start", "center", "flex-end", "space-between"]).optional(),
    wrap: z.enum(["wrap", "nowrap"]).optional(),
  }),
  Card: container({
    variant: z.enum(["elevated", "tinted", "outlined", "flat", "dark"]).optional(),
    href: urlSchema.optional(),
  }),
  Spacer: leaf(),
  Divider: leaf(),

  // Content
  Heading: leaf({ text: longText, level: z.enum(["1", "2", "3", "4"]).optional() }),
  Text: leaf({ text: longText }),
  RichText: leaf({ text: z.string().max(DOCUMENT_LIMITS.richText) }),
  Button: leaf({
    label: shortText,
    href: urlSchema.optional(),
    variant: z.enum(["primary", "light", "outline", "dark", "link"]).optional(),
    size: z.enum(["sm", "md", "lg"]).optional(),
    newTab: z.boolean().optional(),
  }),
  Image: leaf({ src: assetSchema, alt: shortText.optional(), href: urlSchema.optional() }),
  Icon: leaf({ name: z.enum(ICON_NAMES), label: shortText.optional() }),
  List: leaf({
    items: z.array(z.strictObject({ text: z.string().max(1000) })).max(50),
    marker: z.enum(["bullet", "number", "check"]).optional(),
  }),

  // Existing website sections
  SiteSection: leaf({
    section: z
      .string()
      .max(80)
      .regex(/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/, "Invalid section key"),
    // Checked separately: its shape depends on the section.
    content: z.record(z.string(), z.unknown()),
    elements: elementStylesSchema.optional(),
  }),
});

/** Site sections bring their own page-wide layout, so they cannot be nested. */
const ROOT_ONLY = new Set(["SiteSection"]);

/** Block types whose `text` prop is rich-text HTML, sanitised before storage. */
const RICH_TEXT_BLOCKS = new Set(["RichText"]);

const RICH_TEXT_OPTIONS = Object.freeze({
  allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "code"],
  allowedAttributes: { a: ["href", "target", "rel"], p: ["style"], h2: ["style"], h3: ["style"], h4: ["style"] },
  allowedStyles: { "*": { "text-align": [/^(left|center|right|justify)$/] } },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  transformTags: {
    a: (tagName, attribs) => {
      const href = typeof attribs.href === "string" && isSafeUrl(attribs.href) ? attribs.href : "";
      const blank = attribs.target === "_blank";
      return {
        tagName,
        attribs: {
          ...(href ? { href } : {}),
          ...(blank ? { target: "_blank", rel: "noopener noreferrer" } : {}),
        },
      };
    },
  },
});

/** Removes everything but basic formatting, safe links and text alignment. */
export const sanitizeRichText = (html) => sanitizeHtml(String(html), RICH_TEXT_OPTIONS);

const propsSchemas = Object.fromEntries(
  Object.entries(BLOCKS).map(([type, { props }]) => [
    type,
    z.strictObject({
      id: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/, "Invalid block id"),
      ...props,
    }),
  ]),
);

const rootSchema = z.strictObject({
  props: z
    .strictObject({ title: shortText.optional(), description: z.string().max(500).optional() })
    .optional(),
});

const CONTENT_KEY = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ASSET_KEYS = new Set(["src", "image", "logo", "poster"]);

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const checkString = (value, key, path, report) => {
  if (value.length > DOCUMENT_LIMITS.text) return report(path, "Text is too long");
  if (/(href|url)$/i.test(key) && !(value.length <= 2048 && isSafeUrl(value))) {
    return report(path, "Link is not allowed");
  }
  if (ASSET_KEYS.has(key) && !isAssetRef(value)) {
    return report(path, "Image must come from the media library or the website's /images folder");
  }
  if (key === "icon" && !ICON_NAMES.includes(value)) {
    return report(path, "Unknown icon");
  }
  return undefined;
};

/** Validates the free-form content of a site section: plain JSON with safe links. */
const checkContent = (value, key, path, depth, report) => {
  if (depth > DOCUMENT_LIMITS.contentDepth) return report(path, "Content is nested too deeply");
  if (typeof value === "string") return checkString(value, key, path, report);
  if (value === null || typeof value === "boolean" || Number.isFinite(value)) return undefined;

  if (Array.isArray(value)) {
    if (value.length > DOCUMENT_LIMITS.contentArray) return report(path, "List is too long");
    // Items keep the list's key, so a list of links or images is checked too.
    return value.forEach((item, index) =>
      checkContent(item, key, `${path}.${index}`, depth + 1, report),
    );
  }

  if (!isPlainObject(value)) return report(path, "Unsupported value");

  return Object.entries(value).forEach(([childKey, child]) => {
    if (!CONTENT_KEY.test(childKey) || FORBIDDEN_KEYS.has(childKey)) {
      return report(path, `Invalid field name "${childKey.slice(0, 40)}"`);
    }
    return checkContent(child, childKey, `${path}.${childKey}`, depth + 1, report);
  });
};

const createWalker = (report) => {
  const seenIds = new Set();
  let count = 0;

  const walkNode = (node, path, depth) => {
    if (!isPlainObject(node) || !isPlainObject(node.props)) {
      return report(path, "Block must have a type and props");
    }
    if (Object.keys(node).some((key) => !["type", "props", "readOnly"].includes(key))) {
      return report(path, "Block has unexpected fields");
    }
    if (typeof node.type !== "string" || !Object.hasOwn(BLOCKS, node.type)) {
      return report(`${path}.type`, "Unknown block type");
    }
    if (depth > 0 && ROOT_ONLY.has(node.type)) {
      return report(path, `${node.type} can only be placed at the top level`);
    }

    // Sanitised in place: the walker runs on a private copy of the input.
    if (RICH_TEXT_BLOCKS.has(node.type) && typeof node.props.text === "string") {
      node.props.text = sanitizeRichText(node.props.text);
    }

    const { slots } = BLOCKS[node.type];
    const ownProps = Object.fromEntries(
      Object.entries(node.props).filter(([key]) => !slots.includes(key)),
    );
    const parsed = propsSchemas[node.type].safeParse(ownProps);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) =>
        report([path, "props", ...issue.path].join("."), issue.message),
      );
    }

    const { id } = node.props;
    if (seenIds.has(id)) report(`${path}.props.id`, "Block ids must be unique");
    seenIds.add(id);

    if (node.type === "SiteSection" && isPlainObject(node.props.content)) {
      checkContent(node.props.content, "content", `${path}.props.content`, 0, report);
    }

    return slots.forEach((slot) => {
      if (node.props[slot] === undefined) return;
      walkList(node.props[slot], `${path}.props.${slot}`, depth + 1);
    });
  };

  const walkList = (list, path, depth) => {
    if (!Array.isArray(list)) return report(path, "Expected a list of blocks");
    if (depth > DOCUMENT_LIMITS.depth) return report(path, "Blocks are nested too deeply");
    count += list.length;
    if (count > DOCUMENT_LIMITS.nodes) return report(path, "The page has too many blocks");
    return list.forEach((node, index) => walkNode(node, `${path}.${index}`, depth));
  };

  return walkList;
};

const MAX_ISSUES = 20;

/**
 * Returns `{ data }` for a valid document, or `{ issues }` describing the problems.
 * The stored document is rebuilt from known keys only.
 */
export const validateDocument = (rawInput) => {
  const issues = [];
  const report = (field, message) => {
    if (issues.length < MAX_ISSUES) issues.push({ field, message });
  };

  if (!isPlainObject(rawInput)) {
    return { issues: [{ field: "data", message: "Page data must be an object" }] };
  }
  if (Buffer.byteLength(JSON.stringify(rawInput), "utf8") > DOCUMENT_LIMITS.bytes) {
    return { issues: [{ field: "data", message: "Page data is too large" }] };
  }
  // Work on a copy so sanitising never touches the caller's object.
  const input = structuredClone(rawInput);

  const unknownKey = Object.keys(input).find((key) => !["root", "content", "zones"].includes(key));
  if (unknownKey) report("data", `Unexpected field "${unknownKey.slice(0, 40)}"`);

  // Slots replace the legacy `zones` map, which is therefore required to be empty.
  if (input.zones !== undefined) {
    if (!isPlainObject(input.zones) || Object.keys(input.zones).length > 0) {
      report("data.zones", "Legacy zones are not supported");
    }
  }

  const root = rootSchema.safeParse(input.root ?? {});
  if (!root.success) {
    root.error.issues.forEach((issue) =>
      report(["data", "root", ...issue.path].join("."), issue.message),
    );
  }

  createWalker(report)(input.content, "data.content", 0);

  if (issues.length > 0) return { issues };
  return { data: { root: input.root ?? { props: {} }, content: input.content, zones: {} } };
};

/** Ids of every uploaded file the document refers to. */
export const collectMediaIds = (value, found = new Set()) => {
  if (typeof value === "string") {
    if (MEDIA_REF_PATTERN.test(value)) found.add(value.slice("media:".length));
  } else if (value !== null && typeof value === "object") {
    Object.values(value).forEach((child) => collectMediaIds(child, found));
  }
  return found;
};
