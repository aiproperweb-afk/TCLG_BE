/**
 * Value-level rules for CMS documents: links, asset references, icons and style values.
 * The frontend applies the same rules (`src/lib/cms/values.ts`, `style-properties.ts`,
 * `icons.ts`); change them together.
 *
 * Style values end up inside a stylesheet, so every one of them is matched against
 * a closed list or a strict pattern. Free-form CSS is never accepted.
 */
import { z } from "zod";

export const MEDIA_REF_PATTERN = /^media:[a-f0-9]{24}$/;
/** Files shipped in the website's /public folder. ".." is refused, so no traversal. */
const LOCAL_ASSET_PATTERN = /^\/(images|icons)\/(?!.*\.\.)[A-Za-z0-9_\-./]+\.(webp|png|jpe?g|gif|avif|svg)$/;

const LENGTH_PATTERN = /^(0|-?\d{1,4}(\.\d{1,3})?(px|%|rem|em|vw|vh))$/;
const SIZE_PATTERN = /^(auto|0|\d{1,4}(\.\d{1,3})?(px|%|rem|em|vw|vh))$/;
const SPACING_PATTERN = /^(auto|0|-?\d{1,4}(\.\d{1,3})?(px|%|rem|em|vw|vh))$/;
const LINE_HEIGHT_PATTERN = /^(normal|[0-4](\.\d{1,3})?|\d{1,3}(\.\d{1,3})?(px|rem|em|%))$/;
const COLOR_PATTERN =
  /^(transparent|#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\(\s*\d{1,3}%?(\s*[, ]\s*\d{1,3}%?){2}(\s*[,/]\s*(0|1|0?\.\d{1,3}|\d{1,3}%))?\s*\)|var\(--color-[a-z0-9-]{1,40}\))$/;

/** Icons an editor may place. Mirrors `src/lib/cms/icons.ts` in the frontend. */
export const ICON_NAMES = Object.freeze([
  "AudioLines",
  "Award",
  "Briefcase",
  "Building2",
  "Calendar",
  "Camera",
  "Check",
  "CheckCircle2",
  "ChevronRight",
  "ClipboardList",
  "Clock",
  "Compass",
  "Crown",
  "Eye",
  "Footprints",
  "Gem",
  "Globe",
  "Globe2",
  "Heart",
  "Hotel",
  "Lightbulb",
  "Luggage",
  "Mail",
  "MapPin",
  "Mic",
  "Music",
  "PartyPopper",
  "Phone",
  "Plane",
  "Printer",
  "Rocket",
  "Search",
  "ShieldCheck",
  "Smile",
  "Sparkles",
  "Star",
  "Target",
  "Telescope",
  "ThumbsUp",
  "Ticket",
  "Trophy",
  "Users",
  "Utensils",
  "Wallet",
]);

export const isSafeUrl = (value) => {
  if (value === "") return true;
  // Control characters and whitespace can disguise a scheme such as "javascript:".
  // eslint-disable-next-line no-control-regex -- matching them is the point
  if (/[\u0000- \u007f\\]/.test(value)) return false;
  return /^(\/(?!\/)|#|https?:\/\/|mailto:|tel:)/i.test(value);
};

export const isAssetRef = (value) =>
  value === "" || MEDIA_REF_PATTERN.test(value) || LOCAL_ASSET_PATTERN.test(value);

export const urlSchema = z
  .string()
  .max(2048, "Link is too long")
  .refine(isSafeUrl, "Link must be a relative path, #anchor, http(s), mailto or tel address");

export const assetSchema = z
  .string()
  .max(512, "Asset reference is too long")
  .refine(isAssetRef, "Image must come from the media library or the website's /images folder");

const matching = (pattern, label) => z.string().max(80).regex(pattern, `Invalid ${label}`);
const optionalValue = (schema) => z.union([z.literal(""), schema]).optional();

const length = optionalValue(matching(LENGTH_PATTERN, "length"));
const size = optionalValue(matching(SIZE_PATTERN, "size"));
const spacing = optionalValue(matching(SPACING_PATTERN, "spacing"));
const color = optionalValue(matching(COLOR_PATTERN, "colour"));
const choice = (...values) => optionalValue(z.enum(values));

const BOX_SIDES = ["Top", "Right", "Bottom", "Left"];
const sides = (prefix, schema) =>
  Object.fromEntries(BOX_SIDES.map((side) => [`${prefix}${side}`, schema]));

const declarationsSchema = z.strictObject({
  fontFamily: choice("display", "sans", "figtree", "serif", "mono"),
  fontSize: length,
  fontWeight: choice("300", "400", "500", "600", "700", "800", "900"),
  lineHeight: optionalValue(matching(LINE_HEIGHT_PATTERN, "line height")),
  letterSpacing: length,
  textAlign: choice("left", "center", "right", "justify"),
  textTransform: choice("none", "uppercase", "lowercase", "capitalize"),
  textDecoration: choice("none", "underline", "line-through"),
  fontStyle: choice("normal", "italic"),
  color,
  backgroundColor: color,
  backgroundImage: optionalValue(assetSchema),
  backgroundSize: choice("cover", "contain", "auto"),
  backgroundPosition: choice("center", "top", "bottom", "left", "right"),
  gradientFrom: color,
  gradientTo: color,
  gradientAngle: optionalValue(matching(/^([0-9]|[1-9]\d|[12]\d\d|3[0-5]\d|360)deg$/, "angle")),
  borderColor: color,
  borderWidth: length,
  borderStyle: choice("none", "solid", "dashed", "dotted"),
  borderRadius: length,
  boxShadow: choice("none", "soft", "card", "lifted"),
  opacity: optionalValue(matching(/^(0(\.\d{1,2})?|1(\.0{1,2})?)$/, "opacity")),
  ...sides("margin", spacing),
  ...sides("padding", length),
  width: size,
  height: size,
  minWidth: size,
  maxWidth: size,
  minHeight: size,
  maxHeight: size,
  aspectRatio: choice("auto", "1/1", "4/3", "3/2", "16/9", "21/9", "3/4", "2/3", "9/16"),
  objectFit: choice("cover", "contain", "fill"),
  objectPosition: choice("center", "top", "bottom", "left", "right"),
  display: choice("block", "flex", "grid", "inline-block", "none"),
  flexDirection: choice("row", "column", "row-reverse", "column-reverse"),
  flexWrap: choice("wrap", "nowrap"),
  alignItems: choice("stretch", "flex-start", "center", "flex-end"),
  justifyContent: choice("flex-start", "center", "flex-end", "space-between", "space-around"),
  alignSelf: choice("auto", "stretch", "flex-start", "center", "flex-end"),
  gap: length,
  rowGap: length,
  columnGap: length,
  columns: choice("1", "2", "3", "4", "5", "6"),
});

export const styleSetSchema = z.strictObject({
  desktop: declarationsSchema.optional(),
  tablet: declarationsSchema.optional(),
  mobile: declarationsSchema.optional(),
});

/** Path of an element inside a site section, e.g. "section:0>div:1>h2:0". */
const ELEMENT_PATH_PATTERN = /^[a-z][a-z0-9]{0,15}:\d{1,3}(>[a-z][a-z0-9]{0,15}:\d{1,3}){0,19}$/;

export const elementStylesSchema = z
  .record(z.string().regex(ELEMENT_PATH_PATTERN, "Invalid element path"), styleSetSchema)
  .refine((record) => Object.keys(record).length <= 300, "Too many styled elements");
