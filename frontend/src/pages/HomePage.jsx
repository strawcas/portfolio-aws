import Home from "@/components/Home";
import Experience from "@/components/Experience";
import Skillset from "@/components/Skillset";
import Projects from "@/components/Projects";
import About from "@/components/About";
import Contact from "@/components/Contact";
import PortfolioMotion from "@/components/PortfolioMotion";

export default function page() {
    return (
        <PortfolioMotion>
            <Home />
            <Skillset />
            <Experience />
            <Projects />
            <About />
            <Contact />
        </PortfolioMotion>
    );
}
