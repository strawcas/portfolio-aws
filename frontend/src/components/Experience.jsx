import styles from "./Experience.module.css";

import profile from "@data/chatbot-profile.json";

const monthFormatter = new Intl.DateTimeFormat("en", {
    month: "long",
    timeZone: "UTC",
});

export default function Experience() {
    return (
        <section
            id="experience"
            aria-labelledby="experience-heading"
            className={styles.section}
        >
            <div className={styles.container}>
                <header className={styles.heading}>
                    <div className={styles.headingRow}>
                        <h2 id="experience-heading">
                            Work
                            <br />
                            <span>experience.</span>
                        </h2>
                    </div>
                </header>
                {profile.experience.map((job, index) => (
                    <ExperienceEntry
                        key={job.company + job.start}
                        job={job}
                        titleId={
                            index === 0
                                ? "experience-role"
                                : `experience-role-${index + 1}`
                        }
                    />
                ))}
            </div>
        </section>
    );
}

function ExperienceEntry({ job, titleId }) {
    const {
        start,
        end,
        company,
        role,
        location,
        highlights,
        technologies,
    } = job;
    const roleWords = role.split(" ");
    const splitAt = Math.ceil(roleWords.length / 2);
    return (
        <article className={styles.entry} aria-labelledby={titleId}>
            <div className={styles.period}>
                <span className={styles.year}>
                    {start.slice(0, 4)}
                </span>
                <p>
                    <time dateTime={start}>
                        {monthFormatter.format(new Date(start))}
                    </time>
                    {" — "}
                    <time dateTime={end}>
                        {monthFormatter.format(new Date(end))}
                    </time>
                </p>
            </div>
            <div className={styles.details}>
                <div className={styles.companyRow}>
                    <p className={styles.company}>{company}</p>
                </div>
                <h3 id={titleId}>
                    {roleWords.slice(0, splitAt).join(" ")}
                    <br className={styles.desktopBreak} />{" "}
                    {roleWords.slice(splitAt).join(" ")}
                </h3>
                <p className={styles.location}>{location}</p>
                <ul className={styles.highlights}>
                    {highlights.map(
                        ({ title, description }, index) => (
                            <li key={title}>
                                <span
                                    className={styles.number}
                                    aria-hidden="true"
                                >
                                    {String(index + 1).padStart(
                                        2,
                                        "0",
                                    )}
                                </span>
                                <div>
                                    <h4>{title}</h4>
                                    <p>{description}</p>
                                </div>
                            </li>
                        ),
                    )}
                </ul>
                <div className={styles.stack}>
                    <ul aria-label="Technologies used">
                        {technologies.map((technology) => (
                            <li key={technology}>{technology}</li>
                        ))}
                    </ul>
                </div>
            </div>
        </article>
    );
}
