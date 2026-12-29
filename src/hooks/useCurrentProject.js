import { useEffect, useState } from "react";

export function useCurrentProject() {
    const [currentProject, setCurrentProject] = useState(null);

    useEffect(() => {
        if (typeof window.electronAPI?.getCurrentProject !== "function") return;

        let active = true;

        const loadCurrentProject = async () => {
            try {
                const project = await window.electronAPI.getCurrentProject();

                if (active && project) {
                    setCurrentProject(project);
                    console.log("CURRENT PROJECT LOADED:", project);
                }
            } catch (error) {
                console.error("Failed to load current project:", error);
            }
        };

        loadCurrentProject();

        return () => {
            active = false;
        };
    }, []);

    return {
        currentProject,
        setCurrentProject,
    };
}