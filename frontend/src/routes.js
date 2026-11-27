import profile from "@data/chatbot-profile.json";
import HomePage from "./pages/HomePage";
import ProjectsPage from "./pages/ProjectsPage";
import SpherePage from "./pages/SpherePage";
import TestingPage from "./pages/TestingPage";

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
    "/sphere": { ...defaults, Page: SpherePage },
    "/testing": { ...defaults, Page: TestingPage },
};
