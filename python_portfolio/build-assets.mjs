import {
    copyFile,
    mkdir,
    readFile,
    writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as fa from "react-icons/fa";
import * as hi from "react-icons/hi2";
import * as si from "react-icons/si";
import * as tb from "react-icons/tb";

const root = import.meta.dirname;
const source = join(root, "browser");
const output = join(root, "static");
const fontDir = join(output, "fonts");

const iconNames = [
    "FaAws",
    "FaCss3Alt",
    "FaGithub",
    "FaLinkedinIn",
    "HiArrowDown",
    "HiArrowLeft",
    "HiArrowUp",
    "HiArrowUpRight",
    "HiCodeBracket",
    "HiDocument",
    "HiDocumentText",
    "HiMiniPause",
    "HiMiniPlay",
    "HiMinus",
    "HiMiniPaperAirplane",
    "HiPlus",
    "HiMiniXMark",
    "SiAppwrite",
    "SiClaude",
    "SiCloudflare",
    "SiCodeigniter",
    "SiDart",
    "SiDocker",
    "SiExpress",
    "SiFastapi",
    "SiFigma",
    "SiFlutter",
    "SiGit",
    "SiGithubactions",
    "SiHtml5",
    "SiJavascript",
    "SiLangchain",
    "SiLanggraph",
    "SiMariadb",
    "SiModelcontextprotocol",
    "SiMongodb",
    "SiMysql",
    "SiNextdotjs",
    "SiNodedotjs",
    "SiNpm",
    "SiOllama",
    "SiOpenrouter",
    "SiPhp",
    "SiPostgresql",
    "SiPydantic",
    "SiPytest",
    "SiPython",
    "SiQdrant",
    "SiReact",
    "SiSqlalchemy",
    "SiSqlite",
    "SiSupabase",
    "SiTailwindcss",
    "SiThreedotjs",
    "SiTypescript",
    "SiUv",
    "SiVercel",
    "SiVite",
    "SiVitest",
    "TbActivity",
    "TbBrandCSharp",
    "TbBrandOpenai",
    "TbDatabaseSearch",
    "TbHierarchy",
    "TbTestPipe",
];

async function buildIcons() {
    const iconSets = { Fa: fa, Hi: hi, Si: si, Tb: tb };
    const symbols = iconNames.map((name) => {
        const icon = iconSets[name.slice(0, 2)][name];
        const markup = renderToStaticMarkup(createElement(icon));
        return markup
            .replace("<svg", `<symbol id="${name}"`)
            .replace(/ (width|height)="1em"/g, "")
            .replace("</svg>", "</symbol>");
    });
    await writeFile(
        join(output, "icons.svg"),
        `<svg xmlns="http://www.w3.org/2000/svg">\n${symbols.join("\n")}\n</svg>\n`,
    );
}

async function buildStyles() {
    const from = join(source, "site.css");
    const to = join(output, "site.css");
    const css = await readFile(from, "utf8");
    const result = await postcss([
        tailwind({ optimize: true }),
    ]).process(css, { from, to });
    await writeFile(to, result.css);
}

async function copyFont(name) {
    const from = join(
        root,
        "..",
        "node_modules",
        "@fontsource-variable",
        name,
    );
    const font = `${name}-latin-wght-normal.woff2`;
    await Promise.all([
        copyFile(join(from, "files", font), join(fontDir, font)),
        copyFile(
            join(from, "LICENSE"),
            join(fontDir, `${name}-OFL.txt`),
        ),
    ]);
}

await mkdir(fontDir, { recursive: true });
await Promise.all([
    buildStyles(),
    buildIcons(),
    copyFile(
        join(root, "..", "node_modules", "react-icons", "LICENSE"),
        join(output, "icons-LICENSE.txt"),
    ),
    ...["geist", "geist-mono", "montserrat"].map(copyFont),
    build({
        absWorkingDir: root,
        entryPoints: ["browser/site.js"],
        outdir: output,
        bundle: true,
        splitting: true,
        format: "esm",
        minify: true,
        target: "es2022",
        legalComments: "linked",
    }),
]);
