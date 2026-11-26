import { HiArrowUpRight } from "react-icons/hi2";
import profile from "@data/chatbot-profile.json";
import styles from "./About.module.css";

export default function About() {
    return (
        <section
            id="about"
            aria-labelledby="about-heading"
            className={styles.section}
        >
            <div className={styles.container}>
                <div className={styles.sectionLabel}></div>

                <div className={styles.layout}>
                    <figure className={styles.portrait}>
                        <div className={styles.portraitFrame}>
                            <div className={styles.imageWrap}>
                                <img
                                    src="/self-portrait.png"
                                    alt="Joseph Gabriel Castro wearing glasses and a yellow jacket"
                                    className={styles.image}
                                    loading="lazy"
                                />
                            </div>
                            <span
                                className={styles.spark}
                                aria-hidden="true"
                            >
                                ✳
                            </span>
                        </div>
                        <figcaption className={styles.caption}>
                            <span>{profile.name}</span>
                            <span>
                                {profile.role.split(" / ")[0]}
                            </span>
                        </figcaption>
                    </figure>

                    <div className={styles.content}>
                        <header className={styles.heading}>
                            <h2 id="about-heading">
                                The person
                                <br />
                                <span>behind the code.</span>
                            </h2>
                        </header>

                        <div className={styles.bio}>
                            <p className={styles.greeting}>
                                Hi, I&apos;m Joseph.
                            </p>
                            {profile.biography.map((paragraph) => (
                                <p key={paragraph}>{paragraph}</p>
                            ))}
                        </div>

                        <div className={styles.links}>
                            <a
                                className={styles.primaryLink}
                                href="#projects"
                            >
                                Explore my projects
                                <HiArrowUpRight aria-hidden="true" />
                            </a>
                            <a
                                className={styles.secondaryLink}
                                href="#experience"
                            >
                                My experience
                                <HiArrowUpRight aria-hidden="true" />
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
