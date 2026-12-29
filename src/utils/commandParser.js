const SEARCH_KEYWORDS = [
    "latest", "current", "today", "news", "live",
    "price", "score", "winner", "president",
    "prime minister", "election", "stock", "bitcoin",
    "gold", "ipl", "world cup", "yesterday", "this week",
];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Regex ek baar module load par compile hoga
const SEARCH_PATTERN = new RegExp(
    `\\b(?:${SEARCH_KEYWORDS.map(escapeRegex).join("|")})\\b|\\bwon\\b(?!['’]t)|\\b20(?:2[4-9]|[3-9]\\d)\\b`,
    "i"
);

// open, khol, kholo, chalu (naturally covers "open karo", "chalu karo")
const PROJECT_OPEN_PATTERN = /\b(?:open|kholo?|chalu)\b/i;

export const normalizeCommand = (text = "") => {
    if (typeof text !== "string") return "";

    return text
        .toLowerCase()
        .replace(/[.,!?;:'"()।]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
};

export const needsWebSearch = (text = "") => {
    if (typeof text !== "string") return false;
    return SEARCH_PATTERN.test(text);
};

export const isProjectOpenCommand = (text = "") => {
    const cmd = normalizeCommand(text);
    if (!cmd) return false;
    return PROJECT_OPEN_PATTERN.test(cmd);
};