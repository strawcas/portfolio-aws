import profile from "@data/chatbot-profile.json";
import HomePage from "./pages/HomePage";
import ProjectsPage from "./pages/ProjectsPage";
import SpherePage from "./pages/SpherePage";
import TestingPage from "./pages/TestingPage";
import ChatPage from "./pages/ChatPage";

const defaults = {
    title: `${profile.name} | ${profile.role}`,
    description: `Portfolio of ${profile.name}`,
};

export const routes = {
    "/": { ...defaults, Page: HomePage },
    "/projects": {
        Page: ProjectsPage,
        title: `Projects | ${profile.name}`,
        description: `A collection of web, mobile, and full-stack projects by ${profile.name}.`,
    },
    "/chat": {
        Page: ChatPage,
        title: `Chocnut | ${profile.name}`,
        description:
            "Ask Chocnut about Joseph's projects, skills, and experience.",
    },
    "/sphere": { ...defaults, Page: SpherePage },
    "/testing": { ...defaults, Page: TestingPage },
};
