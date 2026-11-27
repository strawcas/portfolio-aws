import {
    HiArrowUpRight,
    HiOutlineAcademicCap,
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

                <div className={styles.entries}>
                    <article
                        className={styles.entry}
                        aria-labelledby="degree-title"
                    >
                        <time
                            className={styles.period}
                            dateTime="2026"
                        >
                            <span className={styles.year}>2026</span>
                        </time>
                        <div className={styles.details}>
                            <p className={styles.provider}>
                                Tarlac State University
                            </p>
                            <h3 id="degree-title">
                                Bachelor of Science in Computer
                                Science
                            </h3>
                            <p className={styles.honor}>
                                <HiOutlineAcademicCap aria-hidden="true" />
                                Cum Laude
                            </p>
                        </div>
                    </article>

                    <article
                        className={styles.entry}
                        aria-labelledby="course-title"
                    >
                        <time
                            className={styles.period}
                            dateTime="2026-11-26"
                        >
                            <span className={styles.year}>2026</span>{" "}
                            <span className={styles.month}>
                                November
                            </span>
                        </time>
                        <div className={styles.details}>
                            <p className={styles.provider}>
                                Udemy{" "}
                                <span>
                                    · Certificate of completion
                                </span>
                            </p>
                            <h3 id="course-title">
                                AI FDE: The Forward Deployed Engineer
                                &amp; Agentic AI Architect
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
                        </div>
                    </article>
                </div>
            </div>
        </section>
    );
}
