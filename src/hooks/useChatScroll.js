import { useEffect } from "react";

export function useChatScroll(chatRef, messages, loading) {
    useEffect(() => {
        const container = chatRef?.current;
        if (!container) return;

        container.scrollTo({
            top: container.scrollHeight,
            behavior: "smooth",
        });
    }, [chatRef, messages, loading]);
}