import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const path = (relative) =>
    fileURLToPath(new URL(relative, import.meta.url));
const api = process.env.PORTFOLIO_WEB_URL ?? "http://127.0.0.1:8000";

export default defineConfig(({ command }) => ({
    root: path("./"),
    publicDir: command === "serve" ? path("../public") : false,
    resolve: {
        alias: { "@": path("./src"), "@data": path("../data") },
    },
    oxc: { jsx: { runtime: "automatic" } },
    css: {
        postcss: path("../"),
        modules: {
            generateScopedName(local, filename) {
                const component = filename.split(/[/\\\\]/).at(-1);
                return `${component.split(".")[0].toLowerCase()}-${local}`;
            },
        },
    },
    ssr: { noExternal: ["gsap"] },
    server: {
        host: "127.0.0.1",
        fs: { allow: [path("../")] },
        proxy: { "/api": api, "/healthz": api },
    },
    build: {
        rollupOptions: {
            output: {
                assetFileNames: ({ names }) =>
                    names.some((name) =>
                        /-latin-wght-normal\.woff2$/.test(name),
                    )
                        ? "static/fonts/[name][extname]"
                        : "assets/[name]-[hash][extname]",
            },
        },
    },
}));
