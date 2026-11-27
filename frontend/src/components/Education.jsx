import {
    HiArrowUpRight,
    HiOutlineAcademicCap,
    HiOutlineCheckBadge,
} from "react-icons/hi2";
import styles from "./Education.module.css";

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

                <article
                    className={styles.entry}
                    aria-labelledby="course-title"
                >
                    <header className={styles.entryHeader}>
                        <p className={styles.provider}>
                            <HiOutlineCheckBadge aria-hidden="true" />
                            <span>
                                Udemy{" "}
                                <span className={styles.credential}>
                                    · Certificate of completion
                                </span>
                            </span>
                        </p>
                        <time
                            className={styles.period}
                            dateTime="2026-11-26"
                        >
                            November 2026
                        </time>
                    </header>
                    <h3 id="course-title">
                        AI FDE: The Forward Deployed Engineer &amp;
                        Agentic AI Architect
                    </h3>
                    <p className={styles.instructor}>
                        Taught by Ed Donner
                    </p>
                    <div className={styles.links}>
                        <a
                            href="/FDE_Cert.pdf"
                            target="_blank"
                            rel="noopener"
                        >
                            View certificate (PDF)
                            <HiArrowUpRight aria-hidden="true" />
                        </a>
                        <a
                            href="https://ude.my/UC-33d2ac71-2c14-4ce4-897c-c770d31fc1f9"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Verify on Udemy
                            <HiArrowUpRight aria-hidden="true" />
                        </a>
                    </div>
                </article>
            </div>
        </section>
    );
}
