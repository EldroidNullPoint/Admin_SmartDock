// Port of EquipmentImages.kt: the photo is derived from the item's name and
// category — no image field is stored in Firestore.
const SLUG_KEYWORDS = [
  ["tripod", ["tripod", "mic stand", "light stand"]],
  ["extension_cord", ["extension", "extension cord", "power strip", "outlet"]],
  ["projector", ["projector", "lcd projector", "beamer"]],
  ["microphone", ["microphone", "mic", "mics", "lapel", "lavalier"]],
  ["speaker", ["speaker", "speakers", "loudspeaker", "pa system", "sound system"]],
  ["laptop", ["laptop", "notebook", "macbook", "chromebook"]],
  ["tablet", ["tablet", "ipad"]],
  ["camera", ["camera", "dslr", "camcorder", "webcam"]],
  ["printer", ["printer", "scanner"]],
  ["remote", ["remote", "clicker", "presenter", "pointer"]],
  ["charger", ["charger", "power adapter", "power brick"]],
  ["cable", ["cable", "hdmi", "vga", "adapter", "connector", "cord"]],
];

// Photos that exist in /public/equipment (copied from the Android app).
const AVAILABLE_PHOTOS = new Set([
  "tripod",
  "extension_cord",
  "projector",
  "microphone",
  "speaker",
  "laptop",
  "tablet",
  "camera",
  "printer",
  "cable",
]);

export function slugFor(name = "", category = "") {
  const haystack = `${category} ${name}`.toLowerCase();
  const words = new Set(haystack.split(/[^a-z0-9]+/).filter(Boolean));
  for (const [slug, keywords] of SLUG_KEYWORDS) {
    for (const kw of keywords) {
      const hit = kw.includes(" ") ? haystack.includes(kw) : words.has(kw);
      if (hit) return slug;
    }
  }
  return null;
}

export const PLACEHOLDER_IMAGE = "/equipment/equip_placeholder.jpg";

export function imageFor(name, category) {
  const slug = slugFor(name, category);
  if (slug && AVAILABLE_PHOTOS.has(slug)) return `/equipment/equip_${slug}.jpg`;
  return PLACEHOLDER_IMAGE;
}
