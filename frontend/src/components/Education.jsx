import {
    HiArrowUpRight,
    HiOutlineAcademicCap,
    HiOutlineCheckBadge,
} from "react-icons/hi2";
import profile from "@data/chatbot-profile.json";
import styles from "./Education.module.css";

const udemyCourses = profile.training.filter(
    (entry) => entry.provider === "Udemy",
);

const trainingDate = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
});

export default function Education() {
    return (
        <section
            id="education"
            aria-labelledby="education-heading"
            className={styles.section}
        >
            <div className={styles.container}>
                <h2 id="education-heading" className={styles.heading}>
                    Education <span>&amp; training.</span>
                </h2>

                <article
                    className={styles.entry}
                    aria-labelledby="degree-title"
                >
                    <header className={styles.entryHeader}>
                        <p className={styles.provider}>
                            <HiOutlineAcademicCap aria-hidden="true" />
                            <span>Tarlac State University</span>
                        </p>
                        <p className={styles.period}>
                            <time dateTime="2022">2022</time>–
                            <time dateTime="2026">2026</time>
                        </p>
                    </header>
                    <h3 id="degree-title">
                        Bachelor of Science in Computer Science
                    </h3>
                    <p className={styles.honor}>Cum Laude</p>
                </article>

                {udemyCourses.map((entry, index) => {
                    const titleId = `training-title-${index}`;
                    const date = entry.issuedOn ?? entry.completedOn;
                    const detailUrl =
                        entry.verificationUrl ?? entry.courseUrl;
                    const detailLabel = entry.verificationUrl
                        ? (entry.verificationLabel ??
                          "Verify credential")
                        : `View course on ${entry.provider}`;
                    const EntryIcon = entry.credential
                        ? HiOutlineCheckBadge
                        : HiOutlineAcademicCap;

                    return (
                        <article
                            className={styles.entry}
                            aria-labelledby={titleId}
                            key={entry.title}
                        >
                            <header className={styles.entryHeader}>
                                <p className={styles.provider}>
                                    <EntryIcon aria-hidden="true" />
                                    <span>
                                        {entry.provider}{" "}
                                        <span
                                            className={
                                                styles.credential
                                            }
                                        >
                                            ·{" "}
                                            {entry.credential ??
                                                entry.studyStatus}
                                        </span>
                                    </span>
                                </p>
                                {date && (
                                    <time
                                        className={styles.period}
                                        dateTime={date}
                                    >
                                        {trainingDate.format(
                                            new Date(date),
                                        )}
                                    </time>
                                )}
                            </header>
                            <h3 id={titleId}>{entry.title}</h3>
                            {entry.instructor && (
                                <p className={styles.instructor}>
                                    Taught by {entry.instructor}
                                </p>
                            )}
                            <div className={styles.links}>
                                {entry.certificateUrl && (
                                    <a
                                        href={entry.certificateUrl}
                                        target="_blank"
                                        rel="noopener"
                                    >
                                        View certificate (PDF)
                                        <HiArrowUpRight aria-hidden="true" />
                                    </a>
                                )}
                                {detailUrl && (
                                    <a
                                        href={detailUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`${detailLabel} for ${entry.title}`}
                                    >
                                        {detailLabel}
                                        <HiArrowUpRight aria-hidden="true" />
                                    </a>
                                )}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
