import { useCallback, useRef, useState } from "react";

export function usePendingCall() {
    const pendingCallRef = useRef(null);
    const [pendingCall, setPendingCall] = useState(null);

    const setPendingCallSafe = useCallback((value) => {
        const nextValue =
            typeof value === "function" ? value(pendingCallRef.current) : value;

        pendingCallRef.current = nextValue;
        setPendingCall(nextValue);
    }, []);

    return {
        pendingCall,
        pendingCallRef,
        setPendingCall,
        setPendingCallSafe,
    };
}