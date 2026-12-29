const FILE_REGEX = /\b[\w.-]+\.(?:js|jsx|ts|tsx|java|py|html|css|json)\b/gi;
const FOLDER_MATCH_REGEX = /(?:with|and)\s+(.+?)\s+folders?/i;
const FOLDER_SPLIT_REGEX = /\s*,\s*(?:and\s+)?|\s+and\s+/i;

// Covers: open, start, launch, run, show, execute, khol, kholo, chalu karo
// ("open karo" and "start karo" are already covered by "open" and "start")
const OPEN_INTENT_PATTERN =
    /\b(?:open|start|launch|run|show|execute|kholo?|chalu\s+karo)\b/i;

const APP_ALIASES = {
    calculator: ["calculator", "calculater", "calculate", "calci"],
    notepad: ["notepad", "note pad", "notes"],
    vscode: ["vscode", "vs code", "visual studio code", "visual code"],
    chrome: ["chrome", "google chrome"],
    explorer: [
        "file explorer",
        "file system",
        "windows explorer",
        "file manager",
        "files",
    ],
    spotify: ["spotify"],
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const APP_PATTERNS = Object.entries(APP_ALIASES).map(([app, aliases]) => [
    app,
    new RegExp(
        `\\b(?:${aliases
            .map((alias) => escapeRegex(alias).replace(/\s+/g, "\\s+"))
            .join("|")})\\b`,
        "i"
    ),
]);

const addUniqueIgnoreCase = (list, seen, value) => {
    const clean = value.trim();
    if (!clean) return;

    const key = clean.toLowerCase();
    if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
    }
};

export const parseProjectStructure = (cmd = "") => {
    const folders = ["src"];
    const files = ["src/scb.js"];

    if (typeof cmd !== "string" || !cmd.trim()) {
        return { folders, files };
    }

    const seenFolders = new Set(folders.map((f) => f.toLowerCase()));
    const seenFiles = new Set(files.map((f) => f.toLowerCase()));

    const folderMatch = cmd.match(FOLDER_MATCH_REGEX);

    if (folderMatch) {
        const detectedFolders = folderMatch[1].split(FOLDER_SPLIT_REGEX);
        detectedFolders.forEach((folder) =>
            addUniqueIgnoreCase(folders, seenFolders, folder)
        );
    }

    const detectedFiles = cmd.match(FILE_REGEX) || [];
    detectedFiles.forEach((file) =>
        addUniqueIgnoreCase(files, seenFiles, file)
    );

    return { folders, files };
};

export const detectOpenIntent = (cmd = "") => {
    if (typeof cmd !== "string") return false;
    return OPEN_INTENT_PATTERN.test(cmd);
};

export const detectApp = (cmd = "") => {
    if (typeof cmd !== "string") return null;

    for (const [app, pattern] of APP_PATTERNS) {
        if (pattern.test(cmd)) {
            return app;
        }
    }

    return null;
};