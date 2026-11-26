import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = new URL("./", import.meta.url);
const configFile = fileURLToPath(new URL("vite.config.mjs", root));
const templateFile = new URL("dist/index.html", root);
// Generate the browser bundle first, then render the same components in Node.
await build({ configFile });
await build({
    configFile,
    build: {
        ssr: "src/entry-server.jsx",
        outDir: ".prerender",
        emptyOutDir: true,
        rollupOptions: {
            output: { entryFileNames: "entry-server.mjs" },
        },
    },
});
const { renderPages } = await import("./.prerender/entry-server.mjs");
const template = await readFile(templateFile, "utf8");
for (const [filename, html] of await renderPages(template)) {
    await writeFile(new URL(`dist/${filename}`, root), html);
}
