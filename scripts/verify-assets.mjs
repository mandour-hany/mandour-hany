import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const SANS_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';
const MONO_STACK =
  '"JetBrains Mono", "SFMono-Regular", ui-monospace, Consolas, monospace';

const PALETTES = {
  dark: {
    paper: "#0d1013",
    paper2: "#15191c",
    paper3: "#06080b",
    ink: "#eceff2",
    ink2: "#c3c8cc",
    muted: "#9da2a8",
    rule: "#2d3135",
    rule2: "#484e54",
    accent: "#f7b83d",
    accentInk: "#1c0e00",
    accentSoft: "#38280a",
    cool: "#6ebcfc",
    coolSoft: "#142e43",
    ok: "#61cb7c",
  },
  light: {
    paper: "#faf8f4",
    paper2: "#f2f0ec",
    paper3: "#e8e6e1",
    ink: "#17130f",
    ink2: "#3c3733",
    muted: "#625c58",
    rule: "#d3d1cb",
    rule2: "#aeaaa4",
    accent: "#a15c00",
    accentInk: "#faf8f4",
    accentSoft: "#f6e5cf",
    cool: "#116bb5",
    coolSoft: "#dceaf8",
    ok: "#067132",
  },
};

const BANNED_BUZZWORDS = [
  "seamless",
  "robust",
  "world-class",
  "supercharge",
  "unlock",
  "magic",
  "cutting-edge",
  "next-generation",
  "ai-powered",
  "shields.io",
  "github-readme-stats",
];

const BANNED_TITLES = [
  "senior",
  "principal",
  "staff",
  "lead",
  "architect",
  "cto",
  "vp",
  "director",
  "founder",
];

function decodeXmlEntities(text) {
  return text
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function relativeLuminance(hex) {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((h) => parseInt(h, 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function assertXmlWellFormed(svg, fileLabel) {
  const withoutComments = svg.replace(/<!--[\s\S]*?-->/g, "");
  const tagStack = [];
  const tagRegex = /<\/?([a-zA-Z_][\w:-]*)(\s[^<>]*)?\/?>/g;
  let lastIndex = 0;
  let match;

  while ((match = tagRegex.exec(withoutComments)) !== null) {
    const textChunk = withoutComments.slice(lastIndex, match.index);
    if (textChunk.includes("<")) {
      throw new Error(`${fileLabel}: unescaped '<' in text node`);
    }
    const strippedEntities = textChunk.replace(
      /&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,
      ""
    );
    if (strippedEntities.includes("&")) {
      throw new Error(`${fileLabel}: unescaped '&' in text node: ${textChunk}`);
    }

    const fullTag = match[0];
    const tagName = match[1];
    const isClosing = fullTag.startsWith("</");
    const isSelfClosing = fullTag.endsWith("/>");

    if (isClosing) {
      const expected = tagStack.pop();
      if (expected !== tagName) {
        throw new Error(
          `${fileLabel}: mismatched closing tag </${tagName}> (expected </${expected}>)`
        );
      }
    } else if (!isSelfClosing) {
      tagStack.push(tagName);
    }
    lastIndex = tagRegex.lastIndex;
  }

  const trailing = withoutComments.slice(lastIndex).trim();
  if (trailing.length > 0) {
    throw new Error(`${fileLabel}: unexpected trailing content after root tag`);
  }
  if (tagStack.length > 0) {
    throw new Error(`${fileLabel}: unclosed XML tags: ${tagStack.join(", ")}`);
  }
}

function parseAttributes(attrString) {
  const attrs = {};
  const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = attrRegex.exec(attrString)) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2]);
  }
  return attrs;
}

function checkSlopText(text, label) {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  if (emojiRegex.test(text)) {
    throw new Error(`${label}: contains banned emoji`);
  }
  for (const ch of ["\u2014", "\u2013", "\u00b7", "!"]) {
    if (text.includes(ch)) {
      throw new Error(`${label}: contains banned character "${ch}"`);
    }
  }
  const lower = text.toLowerCase();
  for (const buzz of BANNED_BUZZWORDS) {
    if (lower.includes(buzz)) {
      throw new Error(`${label}: contains banned buzzword "${buzz}"`);
    }
  }
  for (const title of BANNED_TITLES) {
    const re = new RegExp(`\\b${title}\\b`, "i");
    if (re.test(text)) {
      throw new Error(`${label}: contains banned title "${title}"`);
    }
  }
}

function verifySvg(svg, expectedViewBox, themeName, expectedTexts, fileLabel) {
  assertXmlWellFormed(svg, fileLabel);

  const rootMatch = svg.match(/<svg\s+([^>]+)>/);
  if (!rootMatch) {
    throw new Error(`${fileLabel}: missing <svg> root element`);
  }
  const rootAttrs = parseAttributes(rootMatch[1]);
  if (rootAttrs.viewBox !== expectedViewBox) {
    throw new Error(
      `${fileLabel}: expected viewBox="${expectedViewBox}", got "${rootAttrs.viewBox}"`
    );
  }
  if (rootAttrs.xmlns !== "http://www.w3.org/2000/svg") {
    throw new Error(`${fileLabel}: invalid xmlns "${rootAttrs.xmlns}"`);
  }
  if (rootAttrs.role !== "img") {
    throw new Error(`${fileLabel}: missing role="img"`);
  }
  if (!rootAttrs["aria-labelledby"]) {
    throw new Error(`${fileLabel}: missing aria-labelledby`);
  }
  if (!/<title\s+id="[^"]+">[^<]+<\/title>/.test(svg)) {
    throw new Error(`${fileLabel}: missing accessible <title>`);
  }
  if (!/<desc\s+id="[^"]+">[^<]+<\/desc>/.test(svg)) {
    throw new Error(`${fileLabel}: missing accessible <desc>`);
  }

  // Ban gradients, filters, shadows, oklch, @import, external URLs
  for (const forbidden of [
    "oklch(",
    "linearGradient",
    "radialGradient",
    "<filter",
    "drop-shadow",
    "@import",
  ]) {
    if (svg.toLowerCase().includes(forbidden.toLowerCase())) {
      throw new Error(`${fileLabel}: forbidden construct "${forbidden}"`);
    }
  }

  const urls = svg.match(/https?:\/\/[^\s"'<>]+/gi) || [];
  for (const url of urls) {
    if (url !== "http://www.w3.org/2000/svg") {
      throw new Error(`${fileLabel}: unexpected external URL "${url}"`);
    }
  }

  // Verify palette tokens on every fill and stroke
  const palette = PALETTES[themeName];
  const allowedColors = new Set([
    ...Object.values(palette).map((c) => c.toLowerCase()),
    "none",
  ]);
  const colorMatches = svg.matchAll(/\b(?:fill|stroke)\s*=\s*"([^"]+)"/g);
  for (const m of colorMatches) {
    const val = m[1].toLowerCase();
    if (!allowedColors.has(val)) {
      throw new Error(
        `${fileLabel}: color "${m[1]}" does not belong to ${themeName} palette`
      );
    }
  }

  // Verify text nodes: font weights, mono-only rules, bounding heuristics, approved copy
  const allowedMonoTexts = new Set(["01", "02", "03", "04", "L1", "L2", "L3", "L4", "@mandour-hany"]);
  const textRegex = /<text\s+([^>]*)>([\s\S]*?)<\/text>/g;
  const extractedTexts = [];
  let tm;
  while ((tm = textRegex.exec(svg)) !== null) {
    const attrs = parseAttributes(tm[1]);
    const content = decodeXmlEntities(tm[2].trim());
    extractedTexts.push(content);
    checkSlopText(content, `${fileLabel} text "${content}"`);

    const weight = attrs["font-weight"] || "400";
    if (!["400", "500"].includes(weight)) {
      throw new Error(
        `${fileLabel}: invalid font-weight "${weight}" on "${content}" (only 400 or 500 allowed)`
      );
    }

    const family = attrs["font-family"] || "";
    const isMono = family === MONO_STACK;
    const isSans = family === SANS_STACK;
    if (!isMono && !isSans) {
      throw new Error(
        `${fileLabel}: unexpected font-family "${family}" on "${content}"`
      );
    }
    if (isMono && !allowedMonoTexts.has(content)) {
      throw new Error(
        `${fileLabel}: mono font used on non-ID/handle text "${content}"`
      );
    }
    if (!isMono && allowedMonoTexts.has(content)) {
      throw new Error(
        `${fileLabel}: ID/handle "${content}" must use mono stack`
      );
    }

    // Bounding-box heuristic check (approximate glyph width <= available width)
    const x = Number(attrs.x || 0);
    const fontSize = Number(attrs["font-size"] || 13);
    const approxWidth = content.length * fontSize * (isMono ? 0.62 : 0.56);
    const anchor = attrs["text-anchor"] || "start";
    if (anchor === "start") {
      let maxRight = 840 - 16;
      if (fileLabel.includes("hero")) {
        maxRight = x < 352 ? 352 - 12 : 840 - 16;
      } else if (fileLabel.includes("systems") && Number(attrs.y) >= 60 && Number(attrs.y) <= 200) {
        const colIdx = Math.floor(x / 210);
        maxRight = (colIdx + 1) * 210 - 14;
      }
      if (x + approxWidth > maxRight) {
        throw new Error(
          `${fileLabel}: text "${content}" estimated right edge (${(x + approxWidth).toFixed(1)}) exceeds pane bound (${maxRight})`
        );
      }
    }
  }

  for (const expected of expectedTexts) {
    if (!extractedTexts.includes(expected)) {
      throw new Error(`${fileLabel}: missing expected text "${expected}"`);
    }
  }
}

function verifyContrast() {
  for (const [mode, p] of Object.entries(PALETTES)) {
    const surfaces = ["paper", "paper2"];
    const foregrounds = ["ink", "ink2", "muted", "accent", "cool"];
    for (const bgKey of surfaces) {
      for (const fgKey of foregrounds) {
        const ratio = contrastRatio(p[fgKey], p[bgKey]);
        if (ratio < 4.5) {
          throw new Error(
            `${mode} contrast failure: ${fgKey} (${p[fgKey]}) on ${bgKey} (${p[bgKey]}) = ${ratio.toFixed(2)}:1 (< 4.5:1)`
          );
        }
      }
    }
    const accentPairRatio = contrastRatio(p.accentInk, p.accent);
    if (accentPairRatio < 4.5) {
      throw new Error(
        `${mode} contrast failure: accentInk (${p.accentInk}) on accent (${p.accent}) = ${accentPairRatio.toFixed(2)}:1 (< 4.5:1)`
      );
    }
    for (const fgKey of ["ink", "ink2", "muted"]) {
      const ratio = contrastRatio(p[fgKey], p.paper3);
      if (ratio < 4.5) {
        throw new Error(
          `${mode} contrast failure: ${fgKey} (${p[fgKey]}) on paper3 (${p.paper3}) = ${ratio.toFixed(2)}:1 (< 4.5:1)`
        );
      }
    }
  }
}

async function main() {
  const requiredFiles = [
    "profile.config.json",
    "scripts/build-assets.mjs",
    "assets/hero-dark.svg",
    "assets/hero-light.svg",
    "assets/systems-dark.svg",
    "assets/systems-light.svg",
    "README.md",
    "preview/index.html",
  ];

  for (const rel of requiredFiles) {
    const full = path.join(ROOT_DIR, rel);
    const info = await stat(full);
    if (!info.isFile() || info.size === 0) {
      throw new Error(`Required file missing or empty: ${rel}`);
    }
  }

  const configRaw = await readFile(path.join(ROOT_DIR, "profile.config.json"), "utf8");
  const config = JSON.parse(configRaw);
  checkSlopText(configRaw, "profile.config.json");

  if (!Array.isArray(config.links) || config.links.length > 0) {
    throw new Error("profile.config.json: links must be empty");
  }
  if (/https?:\/\//i.test(configRaw)) {
    throw new Error("profile.config.json: unexpected http(s) URL found");
  }

  const readme = await readFile(path.join(ROOT_DIR, "README.md"), "utf8");
  checkSlopText(readme, "README.md");
  if (/https?:\/\//i.test(readme)) {
    throw new Error("README.md: unexpected http(s) URL found");
  }
  if (!readme.includes("## What I build") || !readme.includes("## Working principles")) {
    throw new Error("README.md: missing required headings");
  }
  if (!readme.includes(config.privateNotice)) {
    throw new Error("README.md: missing privateNotice footer");
  }

  verifyContrast();

  const heroExpectedTexts = [
    config.name,
    ...config.heroSubtitleLines,
    "Location",
    config.location,
    "GitHub",
    config.handle,
    config.focusLabel,
    config.focusText,
    "Id",
    "Domain",
    "Primary focus",
    ...config.domains.flatMap((d) => [d.id, d.domain, ...d.scopeLines]),
  ];

  const systemsExpectedTexts = [
    config.systemsTitle,
    config.systemsSubtitle,
    ...config.layers.flatMap((l) => [l.id, l.title, ...l.items]),
    config.approachLabel,
    config.approachText,
  ];

  for (const mode of ["dark", "light"]) {
    const heroSvg = await readFile(
      path.join(ROOT_DIR, `assets/hero-${mode}.svg`),
      "utf8"
    );
    verifySvg(
      heroSvg,
      "0 0 840 296",
      mode,
      heroExpectedTexts,
      `assets/hero-${mode}.svg`
    );

    const systemsSvg = await readFile(
      path.join(ROOT_DIR, `assets/systems-${mode}.svg`),
      "utf8"
    );
    verifySvg(
      systemsSvg,
      "0 0 840 256",
      mode,
      systemsExpectedTexts,
      `assets/systems-${mode}.svg`
    );
  }

  console.log(
    "ALL CHECKS PASSED: 4 SVGs, README.md, profile.config.json, preview/index.html (XML, palette, contrast >= 4.5:1 AA, typography, bounds, zero slop)."
  );
}

main().catch((err) => {
  console.error(`VERIFICATION FAILED: ${err.message}`);
  process.exit(1);
});
