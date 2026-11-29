import styles from "./Skillset.module.css";
import profile from "@data/chatbot-profile.json";

const groups = [
    { name: "Languages", key: "languages" },
    { name: "AI Engineering", key: "aiEngineering" },
    { name: "Web & App Frameworks", key: "webAndAppFrameworks" },
    {
        name: "Databases & Data Access",
        key: "databasesAndDataAccess",
    },
    { name: "Cloud & DevOps", key: "cloudAndDevOps" },
    { name: "Testing", key: "testing" },
    { name: "Development Tools", key: "developmentTools" },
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
                    <h2 id="skills-heading">
                        The tech <span>behind it.</span>
                    </h2>
                </header>
                <div className={styles.groups}>
                    {groups.map(({ key, name }) => (
                        <p className={styles.group} key={key}>
                            <strong>{name}</strong>
                            {": "}
                            {profile.skills[key].join(", ")}
                        </p>
                    ))}
                </div>
            </div>
        </section>
    );
}
