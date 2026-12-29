import { useEffect, useState } from "react";

const TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23", // midnight par "24:00" ke bajay "00:00"
});

const getFormattedTime = () => TIME_FORMATTER.format(new Date());

const POLL_INTERVAL_MS = 5000;

function startPolling(fetcher, onSuccess, label) {
    let active = true;
    let inFlight = false;

    const load = async () => {
        if (inFlight || !active) return;
        inFlight = true;

        try {
            const data = await fetcher();
            if (active) onSuccess(data);
        } catch (error) {
            console.error(`${label} monitoring failed:`, error);
        } finally {
            inFlight = false;
        }
    };

    load();
    const interval = setInterval(load, POLL_INTERVAL_MS);

    return () => {
        active = false;
        clearInterval(interval);
    };
}

export function useSystemMonitor() {
    const [clock, setClock] = useState(getFormattedTime);
    const [ramInfo, setRamInfo] = useState(null);
    const [diskInfo, setDiskInfo] = useState(null);

    // Live clock
    useEffect(() => {
        const updateClock = () => {
            const next = getFormattedTime();
            setClock((prev) => (prev === next ? prev : next));
        };

        const interval = setInterval(updateClock, 1000);
        return () => clearInterval(interval);
    }, []);

    // RAM monitoring
    useEffect(() => {
        if (typeof window.electronAPI?.getRamInfo !== "function") return;

        return startPolling(() => window.electronAPI.getRamInfo(), setRamInfo, "RAM");
    }, []);

    // Disk monitoring
    useEffect(() => {
        if (typeof window.electronAPI?.getDiskInfo !== "function") return;

        return startPolling(() => window.electronAPI.getDiskInfo(), setDiskInfo, "Disk");
    }, []);

    return { clock, ramInfo, diskInfo };
}