import { mkdir, readFile, writeFile } from "node:fs/promises";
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

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function collectConfigCopy(config) {
  const strings = [
    config.name,
    config.handle,
    config.location,
    config.bio,
    ...config.heroSubtitleLines,
    config.focusLabel,
    config.focusText,
    config.systemsTitle,
    config.systemsSubtitle,
    config.approachLabel,
    config.approachText,
    config.privateNotice,
    ...config.workingPrinciples,
  ];
  for (const d of config.domains) {
    strings.push(d.id, d.domain, ...d.scopeLines);
  }
  for (const l of config.layers) {
    strings.push(l.id, l.title, ...l.items);
  }
  for (const w of config.whatIBuild) {
    strings.push(w.domain, w.detail);
  }
  return strings;
}

function assertCleanCopy(config) {
  const emojiRegex = /\p{Extended_Pictographic}/u;
  const bannedChars = ["\u2014", "\u2013", "\u00b7", "!"];
  const entries = collectConfigCopy(config);

  for (const text of entries) {
    if (emojiRegex.test(text)) {
      throw new Error(`Banned emoji found in copy: ${text}`);
    }
    for (const ch of bannedChars) {
      if (text.includes(ch)) {
        throw new Error(`Banned character "${ch}" found in copy: ${text}`);
      }
    }
    const lower = text.toLowerCase();
    for (const word of BANNED_BUZZWORDS) {
      if (lower.includes(word)) {
        throw new Error(`Banned buzzword "${word}" found in copy: ${text}`);
      }
    }
    for (const title of BANNED_TITLES) {
      const re = new RegExp(`\\b${title}\\b`, "i");
      if (re.test(text)) {
        throw new Error(`Banned title "${title}" found in copy: ${text}`);
      }
    }
  }
}

function buildHeroSvg(config, themeName) {
  const t = PALETTES[themeName];
  const sans = escapeXml(SANS_STACK);
  const mono = escapeXml(MONO_STACK);

  const rowDividers = [107, 170, 233]
    .map(
      (y) =>
        `    <line x1="352" y1="${y}" x2="840" y2="${y}" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`
    )
    .join("\n");

  const subtitleY = [98, 118, 138];
  const subtitleNodes = config.heroSubtitleLines
    .slice(0, 3)
    .map(
      (line, idx) =>
        `    <text x="28" y="${subtitleY[idx]}" font-family="${sans}" font-size="14" font-weight="400" letter-spacing="0" fill="${t.ink2}">${escapeXml(line)}</text>`
    )
    .join("\n");

  const domainRows = config.domains
    .slice(0, 4)
    .map((item, idx) => {
      const rowTop = 44 + idx * 63;
      const line1 = item.scopeLines[0] ?? "";
      const line2 = item.scopeLines[1] ?? "";
      return [
        `    <text x="372" y="${rowTop + 26}" font-family="${mono}" font-size="13" font-weight="500" letter-spacing="0" style="font-variant-numeric: tabular-nums" fill="${t.cool}">${escapeXml(item.id)}</text>`,
        `    <text x="416" y="${rowTop + 26}" font-family="${sans}" font-size="14" font-weight="500" letter-spacing="0" fill="${t.ink}">${escapeXml(item.domain)}</text>`,
        `    <text x="552" y="${rowTop + 26}" font-family="${sans}" font-size="13" font-weight="400" letter-spacing="0" fill="${t.ink2}">${escapeXml(line1)}</text>`,
        `    <text x="552" y="${rowTop + 44}" font-family="${sans}" font-size="13" font-weight="400" letter-spacing="0" fill="${t.ink2}">${escapeXml(line2)}</text>`,
      ].join("\n");
    })
    .join("\n");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 296" width="840" height="296" role="img" aria-labelledby="hero-title hero-desc">`,
    `  <title id="hero-title">${escapeXml(config.name)} profile and scope ledger</title>`,
    `  <desc id="hero-desc">${escapeXml(config.bio)}</desc>`,
    `  <defs>`,
    `    <clipPath id="hero-clip">`,
    `      <rect x="0.5" y="0.5" width="839" height="295" rx="10" />`,
    `    </clipPath>`,
    `  </defs>`,
    `  <g clip-path="url(#hero-clip)">`,
    `    <rect x="0" y="0" width="352" height="252" fill="${t.paper}" />`,
    `    <rect x="0" y="252" width="352" height="44" fill="${t.paper3}" />`,
    `    <rect x="352" y="0" width="488" height="296" fill="${t.paper2}" />`,
    `    <rect x="352" y="0" width="488" height="44" fill="${t.paper}" />`,
    `    <line x1="352" y1="0" x2="352" y2="296" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`,
    `    <line x1="0" y1="188" x2="352" y2="188" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`,
    `    <line x1="0" y1="252" x2="352" y2="252" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`,
    `    <line x1="352" y1="44" x2="840" y2="44" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`,
    rowDividers,
    `    <text x="28" y="64" font-family="${sans}" font-size="30" font-weight="500" letter-spacing="-0.03em" fill="${t.ink}">${escapeXml(config.name)}</text>`,
    subtitleNodes,
    `    <text x="28" y="210" font-family="${sans}" font-size="12" font-weight="400" letter-spacing="0" fill="${t.muted}">Location</text>`,
    `    <text x="28" y="228" font-family="${sans}" font-size="13" font-weight="500" letter-spacing="0" fill="${t.ink}">${escapeXml(config.location)}</text>`,
    `    <text x="148" y="210" font-family="${sans}" font-size="12" font-weight="400" letter-spacing="0" fill="${t.muted}">GitHub</text>`,
    `    <text x="148" y="228" font-family="${mono}" font-size="13" font-weight="500" letter-spacing="0" style="font-variant-numeric: tabular-nums" fill="${t.cool}">${escapeXml(config.handle)}</text>`,
    `    <text x="28" y="278" font-family="${sans}" font-size="12" font-weight="500" letter-spacing="0" fill="${t.accent}">${escapeXml(config.focusLabel)}</text>`,
    `    <text x="80" y="278" font-family="${sans}" font-size="13" font-weight="400" letter-spacing="0" fill="${t.ink2}">${escapeXml(config.focusText)}</text>`,
    `    <text x="372" y="27" font-family="${sans}" font-size="12" font-weight="500" letter-spacing="0" fill="${t.muted}">Id</text>`,
    `    <text x="416" y="27" font-family="${sans}" font-size="12" font-weight="500" letter-spacing="0" fill="${t.muted}">Domain</text>`,
    `    <text x="552" y="27" font-family="${sans}" font-size="12" font-weight="500" letter-spacing="0" fill="${t.muted}">Primary focus</text>`,
    domainRows,
    `  </g>`,
    `  <rect x="0.5" y="0.5" width="839" height="295" rx="10" fill="none" stroke="${t.rule}" stroke-width="1" />`,
    `</svg>`,
    "",
  ].join("\n");
}

function buildSystemsSvg(config, themeName) {
  const t = PALETTES[themeName];
  const sans = escapeXml(SANS_STACK);
  const mono = escapeXml(MONO_STACK);

  const colDividers = [210, 420, 630]
    .map(
      (x) =>
        `    <line x1="${x}" y1="44" x2="${x}" y2="212" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`
    )
    .join("\n");

  const columns = config.layers
    .slice(0, 4)
    .map((layer, idx) => {
      const colX = idx * 210;
      const textX = colX + 24;
      const items = layer.items
        .slice(0, 4)
        .map(
          (item, j) =>
            `    <text x="${textX}" y="${126 + j * 22}" font-family="${sans}" font-size="13" font-weight="400" letter-spacing="0" fill="${t.ink2}">${escapeXml(item)}</text>`
        )
        .join("\n");
      return [
        `    <text x="${textX}" y="72" font-family="${mono}" font-size="12" font-weight="500" letter-spacing="0" style="font-variant-numeric: tabular-nums" fill="${t.cool}">${escapeXml(layer.id)}</text>`,
        `    <text x="${textX}" y="92" font-family="${sans}" font-size="14" font-weight="500" letter-spacing="0" fill="${t.ink}">${escapeXml(layer.title)}</text>`,
        `    <line x1="${colX + 24}" y1="104" x2="${colX + 186}" y2="104" stroke="${t.rule2}" stroke-width="1" shape-rendering="crispEdges" />`,
        items,
      ].join("\n");
    })
    .join("\n");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 256" width="840" height="256" role="img" aria-labelledby="systems-title systems-desc">`,
    `  <title id="systems-title">${escapeXml(config.systemsTitle)}</title>`,
    `  <desc id="systems-desc">${escapeXml(config.systemsSubtitle)}: ${escapeXml(config.approachText)}</desc>`,
    `  <defs>`,
    `    <clipPath id="systems-clip">`,
    `      <rect x="0.5" y="0.5" width="839" height="255" rx="10" />`,
    `    </clipPath>`,
    `  </defs>`,
    `  <g clip-path="url(#systems-clip)">`,
    `    <rect x="0" y="0" width="840" height="44" fill="${t.paper}" />`,
    `    <rect x="0" y="44" width="840" height="168" fill="${t.paper2}" />`,
    `    <rect x="0" y="212" width="840" height="44" fill="${t.paper3}" />`,
    `    <line x1="0" y1="44" x2="840" y2="44" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`,
    `    <line x1="0" y1="212" x2="840" y2="212" stroke="${t.rule}" stroke-width="1" shape-rendering="crispEdges" />`,
    colDividers,
    `    <text x="24" y="27" font-family="${sans}" font-size="13" font-weight="500" letter-spacing="0" fill="${t.ink}">${escapeXml(config.systemsTitle)}</text>`,
    `    <text x="816" y="27" text-anchor="end" font-family="${sans}" font-size="12" font-weight="400" letter-spacing="0" fill="${t.muted}">${escapeXml(config.systemsSubtitle)}</text>`,
    columns,
    `    <text x="24" y="239" font-family="${sans}" font-size="12" font-weight="500" letter-spacing="0" fill="${t.accent}">${escapeXml(config.approachLabel)}</text>`,
    `    <text x="104" y="239" font-family="${sans}" font-size="13" font-weight="400" letter-spacing="0" fill="${t.ink2}">${escapeXml(config.approachText)}</text>`,
    `  </g>`,
    `  <rect x="0.5" y="0.5" width="839" height="255" rx="10" fill="none" stroke="${t.rule}" stroke-width="1" />`,
    `</svg>`,
    "",
  ].join("\n");
}

function buildReadme(config) {
  const tableRows = config.whatIBuild
    .map((row) => `| ${row.domain} | ${row.detail} |`)
    .join("\n");

  const principles = config.workingPrinciples
    .map((item) => `- ${item}`)
    .join("\n");

  return [
    `<picture>`,
    `  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg" />`,
    `  <img alt="${config.name} profile and scope ledger" src="./assets/hero-dark.svg" width="840" />`,
    `</picture>`,
    ``,
    `<picture>`,
    `  <source media="(prefers-color-scheme: dark)" srcset="./assets/systems-dark.svg" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="./assets/systems-light.svg" />`,
    `  <img alt="Systems map across interfaces, services, data, and tooling" src="./assets/systems-dark.svg" width="840" />`,
    `</picture>`,
    ``,
    `## What I build`,
    ``,
    `| Domain | Focus |`,
    `| --- | --- |`,
    tableRows,
    ``,
    `## Working principles`,
    ``,
    principles,
    ``,
    config.privateNotice,
    ``,
  ].join("\n");
}

function buildPreviewHtml(config) {
  const tableRowsHtml = config.whatIBuild
    .map(
      (row) =>
        `            <tr>\n              <td>${escapeHtml(row.domain)}</td>\n              <td>${escapeHtml(row.detail)}</td>\n            </tr>`
    )
    .join("\n");

  const principlesHtml = config.workingPrinciples
    .map((item) => `          <li>${escapeHtml(item)}</li>`)
    .join("\n");

  const renderPanel = (mode) => {
    const label = mode === "dark" ? "GitHub Dark" : "GitHub Light";
    return `    <section class="canvas canvas-${mode}" data-theme-panel="${mode}">
      <div class="readme-shell readme-${mode}">
        <div class="readme-header">${label} preview</div>
        <article class="markdown-body">
          <div class="svg-block">
            <img alt="${escapeHtml(config.name)} profile and scope ledger" src="../assets/hero-${mode}.svg" width="840" />
          </div>
          <div class="svg-block">
            <img alt="Systems map across interfaces, services, data, and tooling" src="../assets/systems-${mode}.svg" width="840" />
          </div>
          <h2>What I build</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Domain</th>
                  <th>Focus</th>
                </tr>
              </thead>
              <tbody>
${tableRowsHtml}
              </tbody>
            </table>
          </div>
          <h2>Working principles</h2>
          <ul>
${principlesHtml}
          </ul>
          <p class="private-notice">${escapeHtml(config.privateNotice)}</p>
        </article>
      </div>
    </section>`;
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(config.name)} GitHub Profile Preview</title>
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
      font-size: 16px;
      line-height: 1.5;
      background: #0d1117;
    }
    .canvas {
      padding: 24px 16px;
      width: 100%;
    }
    .canvas-dark {
      background: #0d1117;
      color: #e6edf3;
    }
    .canvas-light {
      background: #ffffff;
      color: #1f2328;
    }
    .readme-shell {
      max-width: 896px;
      margin: 0 auto;
      border-radius: 6px;
      padding: 24px 28px;
    }
    .readme-dark {
      background: #0d1117;
      border: 1px solid #30363d;
    }
    .readme-light {
      background: #ffffff;
      border: 1px solid #d0d7de;
    }
    .readme-header {
      font-size: 12px;
      font-weight: 500;
      margin-bottom: 16px;
      opacity: 0.72;
    }
    .svg-block {
      margin-bottom: 16px;
    }
    img {
      max-width: 100%;
      height: auto;
      display: block;
    }
    .markdown-body h2 {
      font-size: 1.5em;
      font-weight: 600;
      padding-bottom: 0.3em;
      margin-top: 24px;
      margin-bottom: 16px;
      border-bottom: 1px solid;
    }
    .readme-dark .markdown-body h2 {
      border-bottom-color: #21262d;
    }
    .readme-light .markdown-body h2 {
      border-bottom-color: #d8dee4;
    }
    .table-wrap {
      width: 100%;
      overflow-x: auto;
      margin-bottom: 16px;
    }
    table {
      border-spacing: 0;
      border-collapse: collapse;
      width: 100%;
    }
    th, td {
      padding: 6px 13px;
      text-align: left;
      border: 1px solid;
    }
    th {
      font-weight: 600;
    }
    .readme-dark th, .readme-dark td {
      border-color: #30363d;
    }
    .readme-dark tbody tr:nth-child(2n) {
      background: #161b22;
    }
    .readme-light th, .readme-light td {
      border-color: #d0d7de;
    }
    .readme-light tbody tr:nth-child(2n) {
      background: #f6f8fa;
    }
    ul {
      padding-left: 2em;
      margin-top: 0;
      margin-bottom: 16px;
    }
    li + li {
      margin-top: 0.25em;
    }
    .private-notice {
      margin: 0;
      font-size: 14px;
    }
    @media (max-width: 640px) {
      .canvas {
        padding: 12px 8px;
      }
      .readme-shell {
        padding: 14px 12px;
      }
      th, td {
        padding: 6px 8px;
        font-size: 14px;
      }
    }
  </style>
</head>
<body>
${renderPanel("dark")}
${renderPanel("light")}
  <script>
    (function () {
      var params = new URLSearchParams(window.location.search);
      var theme = params.get("theme") || "both";
      var darkEl = document.querySelector('[data-theme-panel="dark"]');
      var lightEl = document.querySelector('[data-theme-panel="light"]');
      if (theme === "dark") {
        if (lightEl) lightEl.style.display = "none";
        document.body.style.background = "#0d1117";
      } else if (theme === "light") {
        if (darkEl) darkEl.style.display = "none";
        document.body.style.background = "#ffffff";
      }
    })();
  </script>
</body>
</html>
`;
}

async function main() {
  const configPath = path.join(ROOT_DIR, "profile.config.json");
  const rawConfig = await readFile(configPath, "utf8");
  const config = JSON.parse(rawConfig);

  assertCleanCopy(config);

  const assetsDir = path.join(ROOT_DIR, "assets");
  const previewDir = path.join(ROOT_DIR, "preview");
  await mkdir(assetsDir, { recursive: true });
  await mkdir(previewDir, { recursive: true });

  await Promise.all([
    writeFile(path.join(assetsDir, "hero-dark.svg"), buildHeroSvg(config, "dark"), "utf8"),
    writeFile(path.join(assetsDir, "hero-light.svg"), buildHeroSvg(config, "light"), "utf8"),
    writeFile(path.join(assetsDir, "systems-dark.svg"), buildSystemsSvg(config, "dark"), "utf8"),
    writeFile(path.join(assetsDir, "systems-light.svg"), buildSystemsSvg(config, "light"), "utf8"),
    writeFile(path.join(ROOT_DIR, "README.md"), buildReadme(config), "utf8"),
    writeFile(path.join(previewDir, "index.html"), buildPreviewHtml(config), "utf8"),
  ]);

  console.log("Built assets/hero-dark.svg, assets/hero-light.svg, assets/systems-dark.svg, assets/systems-light.svg, README.md, preview/index.html");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
