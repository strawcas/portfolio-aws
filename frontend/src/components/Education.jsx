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
                        <p className={styles.label}>Degree</p>
                        <h3 id="degree-title">
                            Bachelor of Science in Computer Science
                        </h3>
                        <p className={styles.meta}>
                            Tarlac State University ·{" "}
                            <time dateTime="2026">2026</time>
                        </p>
                        <p className={styles.honor}>
                            <HiOutlineAcademicCap aria-hidden="true" />
                            Cum Laude
                        </p>
                    </article>

                    <article
                        className={styles.entry}
                        aria-labelledby="course-title"
                    >
                        <p className={styles.label}>
                            Professional development
                        </p>
                        <h3 id="course-title">
                            AI FDE: The Forward Deployed Engineer
                            &amp; Agentic AI Architect
                        </h3>
                        <p className={styles.meta}>
                            Udemy · Certificate of completion ·{" "}
                            <time dateTime="2026-11-26">
                                November 2026
                            </time>{" "}
                            · 21.5 hours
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
            </div>
        </section>
    );
}
