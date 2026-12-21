import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const outputRoot = process.env.PRODUCT_BUILD_DIR
  ? path.resolve(root, process.env.PRODUCT_BUILD_DIR)
  : path.join(root, "public");
const routes = [
  {
    file: path.join(outputRoot, "projects", "index.html"),
    required: [
      "CUBXXW OS",
      "Product Lab",
      "Work & build notes.",
      "Tormie",
      "https://tormie.com",
      "TestFlight",
      "capri",
      "Early access by request",
      "What this cycle tests",
      "Boundary",
      "https://gettalentsignal.com",
      "https://gettalentsignal.com/demo",
      "https://github.com/getyak/capir",
      "Roamorrow",
      "https://roamorrow.com",
      "https://github.com/getyak/roamorrow",
      "Vantage",
      "Eval Packs",
      "Leafhour",
      "Stay with a book.",
      "https://leafhour.com/en",
      "https://leafhour.com/read?book=gutenberg-alice",
      "https://github.com/getyak/leafhour",
      "leafhour-en.jpg",
      "translations are generated on request.",
      "A group chat for friends and the AI you already use.",
      "The public demo uses fictional conversations and works without signing in.",
      "IMStage",
      "https://imstage.org/?lang=en",
      "imstage-en.jpg",
      "/projects/imstage/",
      "IMStage: Synthetic Conversations for Tests and Evaluation",
    ],
    forbidden: [
      "https://github.com/getyak/tormie",
      "leafhour.jpg",
      "imstage-zh.jpg",
      "imstage.org/?lang=zh",
      "Relationship intelligence for independent recruiters",
      "Google branding review remains pending.",
    ],
  },
  {
    file: path.join(outputRoot, "zh", "projects", "index.html"),
    required: [
      "CUBXXW OS",
      "Product Lab",
      "作品与构建记录",
      "Tormie",
      "https://tormie.com",
      "TestFlight",
      "capri",
      "早期使用申请",
      "这一轮正在验证",
      "边界",
      "https://gettalentsignal.com",
      "https://gettalentsignal.com/demo",
      "https://github.com/getyak/capir",
      "Roamorrow",
      "https://roamorrow.com",
      "https://github.com/getyak/roamorrow",
      "Vantage",
      "Eval Pack",
      "Leafhour",
      "留一点时间，读进一本书。",
      "https://leafhour.com",
      "https://leafhour.com/read?book=gutenberg-alice",
      "https://github.com/getyak/leafhour",
      "leafhour.jpg",
      "翻译按需生成。",
      "朋友和常用的 AI，在同一个群里。",
      "官网演示使用虚构对话，无需登录。",
      "IMStage",
      "https://imstage.org/?lang=zh",
      "imstage-zh.jpg",
      "/zh/projects/imstage/",
      "IMStage：用于测试与评测的合成对话",
    ],
    forbidden: [
      "https://github.com/getyak/tormie",
      "leafhour-en.jpg",
      "https://leafhour.com/en",
      "imstage-en.jpg",
      "imstage.org/?lang=en",
      "面向独立猎头的关系智能工具",
      "Google 新品牌审核仍待通过。",
    ],
  },
];

function visibleText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const failures = [];

for (const route of routes) {
  let html = "";
  try {
    html = await readFile(route.file, "utf8");
  } catch {
    failures.push(`missing rendered route: ${path.relative(root, route.file)}`);
    continue;
  }

  for (const value of route.required) {
    if (!html.includes(value)) {
      failures.push(`${path.relative(root, route.file)} is missing: ${value}`);
    }
  }

  // The Chinese homepage forbids framing. Only the in-window preview uses
  // Leafhour's English address. Keep every ordinary product link localized.
  const localizedHTML = html.replace('"browserURL":"https://leafhour.com/en"', '');
  for (const value of route.forbidden ?? []) {
    if (localizedHTML.includes(value)) {
      failures.push(`${path.relative(root, route.file)} must not serve the other locale's asset: ${value}`);
    }
  }

  const pileInCard = html.match(/<article\b[^>]*\bdata-space-product=(?:"pile-in"|'pile-in'|pile-in)(?=\s|>)[\s\S]*?<\/article>/i)?.[0] || "";
  for (const value of ["Pile In", "https://pilein.im/", "https://pilein.im/#demo", "https://github.com/getyak/pile-in", "/images/products/pile-in-group.webp"]) {
    if (!pileInCard.includes(value)) failures.push(`${path.relative(root, route.file)} is missing ${value} in the Pile In card`);
  }

  // This product-copy policy excludes the imported author's profile, whose
  // quotations and foreign-language biography must retain their punctuation.
  const productCopy = html
    .replace(/<template\b(?=[^>]*\bdata-space-profile-template\b)[^>]*>[\s\S]*?<\/template>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '');
  const text = visibleText(productCopy);
  if (/[—–]/u.test(text)) {
    failures.push(`${path.relative(root, route.file)} contains a visible em/en dash`);
  }

  const h1Count = (html.match(/<h1\b/gi) ?? []).length;
  if (h1Count !== 1) {
    failures.push(`${path.relative(root, route.file)} must render exactly one h1, found ${h1Count}`);
  }

  if (!/data-product-view=(?:"bear"|'bear'|bear)(?:\s|>)/i.test(html)) {
    failures.push(`${path.relative(root, route.file)} must declare BEAR OS as the default view`);
  }

  const bearPanel = html.match(/<section\b[^>]*data-product-panel=(?:"bear"|'bear'|bear)(?:\s|>)[^>]*>/i)?.[0];
  if (!bearPanel || /\shidden(?:\s|=|>)/i.test(bearPanel)) {
    failures.push(`${path.relative(root, route.file)} must render BEAR OS as the default visible panel`);
  }

  const labPanel = html.match(/<section\b[^>]*data-product-panel=(?:"lab"|'lab'|lab)(?:\s|>)[^>]*>/i)?.[0];
  if (!labPanel || !/\shidden(?:\s|=|>)/i.test(labPanel)) {
    failures.push(`${path.relative(root, route.file)} must render Product Lab as the switchable secondary panel`);
  }

  const switchHTML = html.match(/<nav\b[^>]*class=(?:"[^"]*product-view-switch[^"]*"|product-view-switch)[^>]*>([\s\S]*?)<\/nav>/i)?.[1] || '';
  for (const view of ['bear','lab']) {
    if (!new RegExp(`data-product-view-button=(?:"${view}"|'${view}'|${view})(?:\\s|>)`, 'i').test(switchHTML)) {
      failures.push(`${path.relative(root, route.file)} must retain a ${view} view control in Product Lab`);
    }
  }
  const menuHTML = html.match(/<nav\b[^>]*class=(?:"space-menu"|space-menu)[^>]*>([\s\S]*?)<\/nav>/i)?.[1] || '';
  if (!/data-product-view-button=(?:"lab"|'lab'|lab)(?:\s|>)/i.test(menuHTML)) {
    failures.push(`${path.relative(root, route.file)} must offer Product Lab inside the OS menu`);
  }

  if (/role=["']progressbar["']/i.test(html) || /osx-progress/i.test(html)) {
    failures.push(`${path.relative(root, route.file)} still renders decorative completion scoring`);
  }
}

// These pages also consume the catalog; check the localized product cards.
for (const lang of ["en", "zh"]) {
  const prefix = lang === "zh" ? "zh/" : "";
  for (const route of ["index.html", "about/index.html"]) {
    const file = path.join(outputRoot, prefix, route);
    const html = await readFile(file, "utf8");
    for (const value of ["Tormie", "https://tormie.com", "capri", "https://gettalentsignal.com"]) {
      if (!html.includes(value)) failures.push(`${prefix}${route} is missing: ${value}`);
    }
    const cards = html.match(/<article\b[^>]*>[\s\S]*?<\/article>/gi) ?? [];
    const pileInCard = cards.find(card => card.includes("Pile In") && card.includes("https://pilein.im/"));
    const pileInImage = pileInCard?.match(/\/images\/products\/pile-in-group(?:_hu_[a-z0-9]+)?\.webp/)?.[0];
    if (!pileInImage) failures.push(`${prefix}${route} is missing the Pile In product card or screenshot`);
    else {
      try { await stat(path.join(outputRoot, pileInImage.slice(1))); }
      catch { failures.push(`${prefix}${route} refers to a missing Pile In screenshot: ${pileInImage}`); }
    }
    const leafhourURL = lang === "en" ? "https://leafhour.com/en" : "https://leafhour.com";
    const leafhourStem = lang === "en" ? "leafhour-en" : "leafhour";
    for (const value of ["Leafhour", leafhourURL]) {
      if (!html.includes(value)) failures.push(`${prefix}${route} is missing: ${value}`);
    }
    const leafhourImage = html.match(new RegExp(`/images/products/${leafhourStem}(?:_hu_[a-z0-9]+)?\\.(?:jpg|webp)`))?.[0];
    if (!leafhourImage) failures.push(`${prefix}${route} is missing a Leafhour image`);
    else {
      try { await stat(path.join(outputRoot, leafhourImage.slice(1))); }
      catch { failures.push(`${prefix}${route} refers to a missing Leafhour image: ${leafhourImage}`); }
    }
    const productURL = `https://imstage.org/?lang=${lang}`;
    if (!html.includes(productURL)) failures.push(`${prefix}${route} is missing: ${productURL}`);
    // Hugo's existing homepage image pipeline emits responsive WebP variants.
    // Verify a real built image rather than requiring the unprocessed JPG name.
    const image = html.match(new RegExp(`/images/products/imstage-${lang}(?:_hu_[a-z0-9]+)?\\.(?:jpg|webp)`))?.[0];
    if (!image) failures.push(`${prefix}${route} is missing a localized IMStage image`);
    else {
      try { await stat(path.join(outputRoot, image.slice(1))); }
      catch { failures.push(`${prefix}${route} refers to a missing IMStage image: ${image}`); }
    }
  }
}

const screenshots = [
  { file: "tormie-home.webp", label: "Tormie" },
  { file: "roamorrow-home.webp", label: "Roamorrow" },
  { file: "tapacross.jpg", label: "TapAcross" },
  { file: "agent-diff-guard.webp", label: "Agent Diff Guard" },
  { file: "leafhour.jpg", label: "Leafhour (zh)" },
  { file: "leafhour-en.jpg", label: "Leafhour (en)" },
  { file: "capri-home.webp", label: "capri" },
  { file: "imstage-zh.jpg", label: "IMStage (zh)" },
  { file: "imstage-en.jpg", label: "IMStage (en)" },
  { file: "pile-in-group.webp", label: "Pile In" },
];

for (const { file, label } of screenshots) {
  const screenshot = path.join(root, "static", "images", "products", file);
  try {
    const info = await stat(screenshot);
    if (info.size > 180_000) {
      failures.push(`${label} screenshot exceeds 180 KB: ${info.size} bytes`);
    }
  } catch {
    failures.push(`missing real ${label} product screenshot`);
  }
}

if (failures.length > 0) {
  console.error("Product integration check failed:\n");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Product integration check passed for English and Chinese routes.");
