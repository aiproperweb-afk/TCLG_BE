/**
 * Pages that already exist on the TCLG website. Each appears in the CMS and keeps
 * showing its built-in design until an administrator publishes a replacement.
 *
 * The frontend holds the default content for the same paths
 * (`src/components/cms/defaults/`); keep the two lists in step.
 */
const page = (path, title, group) => Object.freeze({ path, title, group });

export const CATALOG_PAGES = Object.freeze([
  page("/", "Homepage", "Main pages"),
  page("/about", "About us", "Main pages"),
  page("/events", "Our events", "Main pages"),
  page("/contact", "Contact", "Main pages"),

  page("/services/corporate-events", "Corporate events", "Services"),
  page("/services/sports", "TCLG Sport", "Services"),
  page("/services/mice-travel", "MICE travel", "Services"),
  page("/services/destination-wedding", "Destination wedding", "Services"),
  page("/services/luxury-travel", "Luxury travel", "Services"),
  page("/services/concerts-signature-events", "Concerts & signature events", "Services"),

  page("/_global/header", "Header and navigation", "Site-wide"),
  page("/_global/footer", "Footer", "Site-wide"),
]);

/** First path segments that custom pages may not use (website routes and static folders). */
export const RESERVED_SEGMENTS = Object.freeze([
  "_global",
  "_next",
  "about",
  "admin",
  "api",
  "cms-media",
  "contact",
  "events",
  "fonts",
  "icons",
  "images",
  "services",
  "videos",
]);
