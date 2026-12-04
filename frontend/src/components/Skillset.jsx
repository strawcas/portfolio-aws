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
    SiClaudecode,
    SiPytest,
    SiVitest,
} from "react-icons/si";
import { FaAws, FaCss3Alt } from "react-icons/fa";
import {
    TbBrandCSharp,
    TbBrandGoogle,
    TbBrandOpenai,
    TbActivity,
    TbBoxMultiple,
    TbBucket,
    TbChartBar,
    TbDatabase,
    TbDatabaseSearch,
    TbHierarchy,
    TbKey,
    TbLambda,
    TbLock,
    TbSql,
    TbStack2,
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
            ["Python", SiPython, "#81b6db"],
            ["TypeScript", SiTypescript, "#8eb9f1"],
            ["JavaScript", SiJavascript, "#ead66b"],
            ["SQL", TbSql, "#8dbdd9"],
            ["PHP", SiPhp, "#aaa3dc"],
            ["Dart", SiDart, "#6cd1dc"],
            ["C#", TbBrandCSharp, "#b89be8"],
            ["HTML", SiHtml5, "#ed9b83"],
            ["CSS", FaCss3Alt, "#8eb9f1"],
        ],
    },
    {
        name: "AI Engineering",
        key: "aiEngineering",
        items: [
            ["LangGraph", SiLanggraph, "#8bd7b2"],
            ["LangChain", SiLangchain, "#8bd7b2"],
            [
                "Retrieval-Augmented Generation (RAG)",
                TbDatabaseSearch,
                "#98b9df",
            ],
            [
                "Model Context Protocol (MCP)",
                SiModelcontextprotocol,
                "#eeeaf6",
            ],
            ["Langfuse", TbActivity, "#b89be8"],
            ["LLM evaluation", TbChartBar, "#98b9df"],
            ["OpenRouter", SiOpenrouter, "#b89be8"],
            ["Ollama", SiOllama, "#eeeaf6"],
            ["Deep Agents", TbHierarchy, "#98b9df"],
            ["Claude Agent SDK", SiClaude, "#ed9b83"],
        ],
    },
    {
        name: "Web & App Frameworks",
        key: "webAndAppFrameworks",
        items: [
            ["FastAPI", SiFastapi, "#8bd7b2"],
            ["Pydantic", SiPydantic, "#eb8ba9"],
            ["React", SiReact, "#8bd5ec"],
            ["Next.js", SiNextdotjs, "#eeeaf6"],
            ["Node.js", SiNodedotjs, "#98c886"],
            ["Express.js", SiExpress, "#d7d2e3"],
            ["Tailwind CSS", SiTailwindcss, "#7cd2db"],
            ["Flutter", SiFlutter, "#7bc8ee"],
            ["CodeIgniter", SiCodeigniter, "#ed9b83"],
        ],
    },
    {
        name: "Databases",
        key: "databasesAndDataAccess",
        items: [
            ["PostgreSQL", SiPostgresql, "#98b9df"],
            ["Supabase", SiSupabase, "#8bd7b2"],
            ["SQLAlchemy Core", SiSqlalchemy, "#ed9b83"],
            ["MongoDB", SiMongodb, "#97cc95"],
            ["MySQL", SiMysql, "#8dbdd9"],
            ["SQLite", SiSqlite, "#8dbdd9"],
            ["MariaDB", SiMariadb, "#c5b4a0"],
            ["Appwrite", SiAppwrite, "#eb8ba9"],
            ["Qdrant", SiQdrant, "#eb8ba9"],
        ],
    },
    {
        name: "Cloud & DevOps",
        key: "cloudAndDevOps",
        items: [
            ["AWS Lambda", TbLambda, "#ecc18c"],
            ["Amazon ECS", TbBoxMultiple, "#ecc18c"],
            ["Amazon S3", TbBucket, "#ecc18c"],
            ["Amazon RDS", TbDatabase, "#ecc18c"],
            ["Amazon Bedrock AgentCore", FaAws, "#ecc18c"],
            ["AWS IAM", TbKey, "#ecc18c"],
            ["AWS CloudFormation", TbStack2, "#ecc18c"],
            ["AWS Secrets Manager", TbLock, "#ecc18c"],
            ["Amazon CloudWatch", TbActivity, "#ecc18c"],
            ["Docker", SiDocker, "#8eb9f1"],
            ["GitHub Actions", SiGithubactions, "#8eb9f1"],
            ["Git", SiGit, "#ed9b83"],
            ["Cloudflare", SiCloudflare, "#ecc18c"],
            ["Vercel", SiVercel, "#eeeaf6"],
        ],
    },
    {
        name: "Testing",
        key: "testing",
        items: [
            ["pytest", SiPytest, "#8eb9f1"],
            ["Vitest", SiVitest, "#98c886"],
            ["Playwright", TbTestPipe, "#8bd7b2"],
        ],
    },
    {
        name: "Development Tools",
        key: "developmentTools",
        items: [
            ["Vite", SiVite, "#b89be8"],
            ["uv", SiUv, "#b89be8"],
            ["npm", SiNpm, "#ed9b83"],
            ["Figma", SiFigma, "#b89be8"],
            ["Codex", TbBrandOpenai, "#eeeaf6"],
            ["Claude Code", SiClaudecode, "#ed9b83"],
            ["Google Antigravity", TbBrandGoogle, "#8eb9f1"],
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
