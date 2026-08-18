import { cp, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

function asPath(value) {
  return value instanceof URL ? fileURLToPath(value) : path.resolve(value);
}

export async function buildStaticSite({ distDir, outputDir }) {
  const source = asPath(distDir);
  const target = asPath(outputDir);

  await mkdir(target, { recursive: true });
  await cp(path.join(source, "client"), target, { recursive: true, force: true });

  const workerUrl = pathToFileURL(path.join(source, "server", "index.js"));
  workerUrl.searchParams.set("static-export", `${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);
  const response = await worker.fetch(
    new Request("https://joyful-keys-h5.vercel.app/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );

  if (!response.ok) throw new Error(`Static render failed with HTTP ${response.status}`);
  await writeFile(path.join(target, "index.html"), await response.text(), "utf8");
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (invokedPath === import.meta.url) {
  await buildStaticSite({ distDir: "dist", outputDir: "vercel-static" });
}
