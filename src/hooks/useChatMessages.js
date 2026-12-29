import { useState, useCallback } from "react";

const INITIAL_MESSAGES = [
    {
        id: "welcome",
        sender: "jarvis",
        text: "Hello Rakheeb! I am Jarvis. How can I help you today?",
    },
];

const createMessageId = () => {
    if (
        typeof crypto !== "undefined" &&
        typeof crypto.randomUUID === "function"
    ) {
        return crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
};

const formatMessageForExport = (msg) => {
    const label = msg.sender === "user" ? "user" : "hello jarvis";
    const fallback = msg.type === "rich" ? "[rich card]" : "[weather card]";
    return `${label}: ${msg.text ?? fallback}`;
};

export function useChatMessages() {
    const [messages, setMessages] = useState(INITIAL_MESSAGES);

    const speak = useCallback((text) => {
        if (text == null || !window.speechSynthesis) return;

        const content = String(text).trim();
        if (!content) return;

        const speech = new SpeechSynthesisUtterance(content);
        speech.lang = "en-US";
        window.speechSynthesis.speak(speech);
    }, []);

    const addJarvisMessage = useCallback((text) => {
        setMessages((prev) => [
            ...prev,
            {
                id: createMessageId(),
                sender: "jarvis",
                text,
            },
        ]);
    }, []);

    const addRichMessage = useCallback((data) => {
        setMessages((prev) => [
            ...prev,
            {
                id: createMessageId(),
                sender: "jarvis",
                type: "rich",
                ...data,
            },
        ]);
    }, []);

    const addWeatherMessage = useCallback((weatherData, city) => {
        setMessages((prev) => [
            ...prev,
            {
                id: createMessageId(),
                sender: "jarvis",
                type: "weather",
                weatherData,
                city,
            },
        ]);
    }, []);

    const downloadChat = useCallback(() => {
        const chatText = messages.map(formatMessageForExport).join("\n\n");
        const blob = new Blob([chatText], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");
        a.href = url;
        a.download = "chat.txt";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, [messages]);

    return {
        messages,
        setMessages,
        speak,
        addJarvisMessage,
        addRichMessage,
        addWeatherMessage,
        downloadChat,
    };
}