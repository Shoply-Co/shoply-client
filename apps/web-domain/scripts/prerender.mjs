import { readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { loadEnv } from "vite";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const clientDirectory = join(projectRoot, "dist", "client");
const prerenderDirectory = join(projectRoot, ".prerender");
const serverEntry = join(prerenderDirectory, "entry-server.js");
const locales = ["ko", "en", "ja"];

const createSitemap = (siteUrl) => {
  const alternates = locales
    .map(
      (locale) =>
        `    <xhtml:link rel="alternate" hreflang="${locale}" href="${siteUrl}/${locale}" />`
    )
    .concat(
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${siteUrl}/ko" />`
    )
    .join("\n");

  const urls = locales
    .map(
      (locale) => `  <url>
    <loc>${siteUrl}/${locale}</loc>
    <changefreq>monthly</changefreq>
    <priority>${locale === "ko" ? "1.0" : "0.9"}</priority>
${alternates}
  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
>
${urls}
</urlset>
`;
};

try {
  const { render } = await import(pathToFileURL(serverEntry).href);

  for (const locale of locales) {
    const htmlPath = join(clientDirectory, `${locale}.html`);
    const template = await readFile(htmlPath, "utf8");
    const rootMarker = '<div id="root"></div>';

    if (!template.includes(rootMarker)) {
      throw new Error(`Missing prerender root in ${locale}.html`);
    }

    const html = template.replace(rootMarker, `<div id="root">${render(locale)}</div>`);
    await writeFile(htmlPath, html);
  }

  const environment = loadEnv("production", projectRoot, "");
  const siteUrl = (
    process.env.VITE_SITE_URL ??
    environment.VITE_SITE_URL ??
    "https://shoply-review-commerce.korpg95274.chatgpt.site"
  ).replace(/\/+$/, "");

  await writeFile(
    join(clientDirectory, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`
  );
  await writeFile(join(clientDirectory, "sitemap.xml"), createSitemap(siteUrl));
} finally {
  await rm(prerenderDirectory, { force: true, recursive: true });
}
