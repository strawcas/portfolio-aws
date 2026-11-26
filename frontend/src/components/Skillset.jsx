import {
    SiJavascript,
    SiTypescript,
    SiPhp,
    SiPython,
    SiDart,
    SiReact,
    SiNextdotjs,
    SiNodedotjs,
    SiExpress,
    SiFastapi,
    SiPydantic,
    SiSqlalchemy,
    SiFlutter,
    SiCodeigniter,
    SiMongodb,
    SiMysql,
    SiPostgresql,
    SiMariadb,
    SiSupabase,
    SiAppwrite,
    SiSqlite,
    SiQdrant,
    SiGit,
    SiGithubactions,
    SiDocker,
    SiCloudflare,
    SiVercel,
    SiFigma,
    SiTailwindcss,
    SiHtml5,
    SiVite,
    SiUv,
    SiNpm,
    SiOllama,
    SiOpenrouter,
    SiLangchain,
    SiLanggraph,
    SiModelcontextprotocol,
    SiClaude,
    SiPytest,
    SiVitest,
} from "react-icons/si";
import { FaAws, FaCss3Alt } from "react-icons/fa";
import {
    TbBrandCSharp,
    TbBrandOpenai,
    TbActivity,
    TbDatabaseSearch,
    TbHierarchy,
    TbTestPipe,
} from "react-icons/tb";
import styles from "./Skillset.module.css";
import profile from "@data/chatbot-profile.json";
import { HiCodeBracket } from "react-icons/hi2";

const groups = [
    {
        name: "Languages",
        key: "languages",
        items: [
            ["TypeScript", SiTypescript, "#8eb9f1"],
            ["JavaScript", SiJavascript, "#ead66b"],
            ["PHP", SiPhp, "#aaa3dc"],
            ["Python", SiPython, "#81b6db"],
            ["Dart", SiDart, "#6cd1dc"],
            ["C#", TbBrandCSharp, "#b89be8"],
            ["HTML", SiHtml5, "#ed9b83"],
            ["CSS", FaCss3Alt, "#8eb9f1"],
        ],
    },
    {
        name: "Frameworks & Libraries",
        key: "frameworksAndLibraries",
        items: [
            ["React.js", SiReact, "#8bd5ec"],
            ["Next.js", SiNextdotjs, "#eeeaf6"],
            ["Node.js", SiNodedotjs, "#98c886"],
            ["Express.js", SiExpress, "#d7d2e3"],
            ["FastAPI", SiFastapi, "#8bd7b2"],
            ["Pydantic", SiPydantic, "#eb8ba9"],
            ["SQLAlchemy Core", SiSqlalchemy, "#ed9b83"],
            ["Flutter", SiFlutter, "#7bc8ee"],
            ["CodeIgniter", SiCodeigniter, "#ed9b83"],
            ["Tailwind CSS", SiTailwindcss, "#7cd2db"],
        ],
    },
    {
        name: "Databases & Platforms",
        key: "databasesAndPlatforms",
        items: [
            ["MongoDB", SiMongodb, "#97cc95"],
            ["MySQL", SiMysql, "#8dbdd9"],
            ["PostgreSQL", SiPostgresql, "#98b9df"],
            ["MariaDB", SiMariadb, "#c5b4a0"],
            ["Supabase", SiSupabase, "#8bd7b2"],
            ["Appwrite", SiAppwrite, "#eb8ba9"],
            ["SQLite", SiSqlite, "#8dbdd9"],
            ["Qdrant", SiQdrant, "#eb8ba9"],
        ],
    },
    {
        name: "AI Tools & Frameworks",
        key: "aiToolsAndFrameworks",
        items: [
            ["Ollama", SiOllama, "#eeeaf6"],
            ["OpenRouter", SiOpenrouter, "#b89be8"],
            ["LangChain", SiLangchain, "#8bd7b2"],
            ["LangGraph", SiLanggraph, "#8bd7b2"],
            ["Langfuse", TbActivity, "#b89be8"],
            ["RAG", TbDatabaseSearch, "#98b9df"],
            ["MCP", SiModelcontextprotocol, "#eeeaf6"],
            ["Deep Agents", TbHierarchy, "#98b9df"],
            ["Claude Agent SDK", SiClaude, "#ed9b83"],
        ],
    },
    {
        name: "Tools",
        key: "tools",
        items: [
            ["Git", SiGit, "#ed9b83"],
            ["uv", SiUv, "#b89be8"],
            ["npm", SiNpm, "#ed9b83"],
            ["Vite", SiVite, "#b89be8"],
            ["GitHub Actions", SiGithubactions, "#8eb9f1"],
            ["Docker", SiDocker, "#8eb9f1"],
            ["AWS", FaAws, "#ecc18c"],
            ["Cloudflare", SiCloudflare, "#ecc18c"],
            ["Vercel", SiVercel, "#eeeaf6"],
            ["Figma", SiFigma, "#b89be8"],
            ["Codex", TbBrandOpenai, "#eeeaf6"],
            ["pytest", SiPytest, "#8eb9f1"],
            ["Vitest", SiVitest, "#98c886"],
            ["Playwright", TbTestPipe, "#8bd7b2"],
        ],
    },
];

export default function Skillset() {
    return (
        <section
            id="skills"
            aria-labelledby="skills-heading"
            className={styles.section}
        >
            <div className={styles.container}>
                <div className={styles.divider} aria-hidden="true">
                    <span />
                </div>
                <header className={styles.header}>
                    <div>
                        <h2 id="skills-heading">
                            The tech <span>behind it.</span>
                        </h2>
                    </div>
                </header>
                <div className={styles.groups}>
                    {groups.map((group) => (
                        <div
                            className={styles.group}
                            key={group.name}
                        >
                            <div className={styles.groupHeading}>
                                <h3>{group.name}</h3>
                            </div>
                            <ul
                                className={styles.icons}
                                aria-label={group.name}
                            >
                                {profile.skills[group.key].map(
                                    (name) => {
                                        const [
                                            ,
                                            Icon = HiCodeBracket,
                                            color,
                                        ] =
                                            group.items.find(
                                                ([label]) =>
                                                    label === name,
                                            ) ?? [];
                                        return (
                                            <li
                                                key={name}
                                                className={
                                                    styles.tech
                                                }
                                                style={{
                                                    "--tech-color":
                                                        color,
                                                }}
                                            >
                                                <Icon
                                                    aria-hidden="true"
                                                    className={
                                                        styles.icon
                                                    }
                                                />
                                                <span>{name}</span>
                                            </li>
                                        );
                                    },
                                )}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
