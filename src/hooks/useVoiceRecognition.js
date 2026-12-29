import { useState, useEffect, useRef, useCallback } from "react";

const SILENCE_THRESHOLD = 12;
const SILENCE_DURATION_MS = 1200;
const MAX_RECORDING_MS = 8000;
const SILENCE_CHECK_INTERVAL_MS = 100;
const ANALYSER_FFT_SIZE = 512;

const stopStreamTracks = (stream) => {
    if (!stream) return;
    stream.getTracks().forEach((track) => track.stop());
};

const closeAudioContext = (audioCtx) => {
    if (audioCtx && audioCtx.state !== "closed") {
        audioCtx.close().catch(() => { });
    }
};

const calculateRms = (dataArray) => {
    let sumSquares = 0;

    for (let i = 0; i < dataArray.length; i++) {
        const v = dataArray[i] - 128;
        sumSquares += v * v;
    }

    return Math.sqrt(sumSquares / dataArray.length);
};

export function useVoiceRecognition(handleCommand) {
    const [isListening, setIsListening] = useState(false);

    // Keep latest command handler available to microphone listeners
    const handleCommandRef = useRef(handleCommand);
    const isMountedRef = useRef(true);
    const isBusyRef = useRef(false);
    const cancelActiveSessionRef = useRef(null);

    useEffect(() => {
        handleCommandRef.current = handleCommand;
    }, [handleCommand]);

    useEffect(() => {
        isMountedRef.current = true;

        return () => {
            isMountedRef.current = false;
            cancelActiveSessionRef.current?.();
            cancelActiveSessionRef.current = null;
            isBusyRef.current = false;
        };
    }, []);

    const setListeningSafe = useCallback((value) => {
        if (isMountedRef.current) {
            setIsListening(value);
        }
    }, []);

    // Browser Speech Recognition
    const startListening = useCallback(() => {
        if (isBusyRef.current) {
            console.log("Microphone session already active.");
            return;
        }

        const SpeechRecognition =
            window.SpeechRecognition || window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            alert("Speech Recognition is not supported in this browser.");
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        isBusyRef.current = true;
        cancelActiveSessionRef.current = () => {
            try {
                recognition.abort();
            } catch {
                // Ignore abort errors if already stopped
            }
        };

        const finishSession = () => {
            isBusyRef.current = false;
            cancelActiveSessionRef.current = null;
            setListeningSafe(false);
        };

        recognition.onstart = () => {
            setListeningSafe(true);
            console.log("Listening...");
        };

        recognition.onend = () => {
            finishSession();
            console.log("Recognition Ended");
        };

        recognition.onresult = (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript;
            if (!transcript) return;

            const text = transcript.toLowerCase();
            console.log("Recognized:", text);
            handleCommandRef.current?.(text);
        };

        recognition.onerror = (event) => {
            finishSession();
            console.log("Error:", event.error);
            alert(`Error: ${event.error}`);
        };

        try {
            recognition.start();
        } catch (error) {
            finishSession();
            console.error("Speech recognition failed to start:", error);
        }
    }, [setListeningSafe]);

    // Electron + Local Whisper Recording
    const startElectronRecording = useCallback(async () => {
        if (isBusyRef.current) {
            console.log("Microphone session already active.");
            return;
        }

        if (typeof window.electronAPI?.sendAudioForTranscription !== "function") {
            console.error("Electron transcription API is unavailable.");
            return;
        }

        isBusyRef.current = true;

        let stream = null;
        let audioCtx = null;
        let mediaRecorder = null;
        let silenceCheckInterval = null;
        let maxRecordingTimeout = null;
        let stopped = false;
        let aborted = false;

        const clearTimers = () => {
            clearInterval(silenceCheckInterval);
            clearTimeout(maxRecordingTimeout);
            silenceCheckInterval = null;
            maxRecordingTimeout = null;
        };

        const resetSession = () => {
            isBusyRef.current = false;
            cancelActiveSessionRef.current = null;
            setListeningSafe(false);
        };

        const stopRecording = (shouldAbort = false) => {
            if (shouldAbort) aborted = true;
            if (stopped) return;
            stopped = true;

            clearTimers();
            closeAudioContext(audioCtx);

            if (mediaRecorder && mediaRecorder.state === "recording") {
                mediaRecorder.stop();
            } else {
                stopStreamTracks(stream);
                resetSession();
            }
        };

        cancelActiveSessionRef.current = () => stopRecording(true);

        try {
            console.log("Starting Electron microphone recording...");

            stream = await navigator.mediaDevices.getUserMedia({ audio: true });

            // Component may have unmounted while waiting for mic permission
            if (!isMountedRef.current || aborted) {
                stopStreamTracks(stream);
                resetSession();
                return;
            }

            mediaRecorder = new MediaRecorder(stream);
            const audioChunks = [];

            audioCtx = new AudioContext();
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();

            analyser.fftSize = ANALYSER_FFT_SIZE;
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            let silenceStart = null;

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunks.push(event.data);
                }
            };

            mediaRecorder.onstart = () => {
                console.log("RECORDING STARTED");
                setListeningSafe(true);

                silenceCheckInterval = setInterval(() => {
                    analyser.getByteTimeDomainData(dataArray);
                    const rms = calculateRms(dataArray);

                    if (rms < SILENCE_THRESHOLD) {
                        if (silenceStart === null) {
                            silenceStart = Date.now();
                        } else if (Date.now() - silenceStart > SILENCE_DURATION_MS) {
                            stopRecording(false);
                        }
                    } else {
                        silenceStart = null;
                    }
                }, SILENCE_CHECK_INTERVAL_MS);

                maxRecordingTimeout = setTimeout(
                    () => stopRecording(false),
                    MAX_RECORDING_MS
                );
            };

            mediaRecorder.onerror = (event) => {
                console.error("MEDIA RECORDER ERROR:", event.error || event);
                clearTimers();
                closeAudioContext(audioCtx);
                stopStreamTracks(stream);
                resetSession();
            };

            mediaRecorder.onstop = async () => {
                // Release microphone immediately once recording finishes
                stopStreamTracks(stream);

                try {
                    if (aborted) return;

                    console.log("RECORDING STOPPED");

                    const audioBlob = new Blob(audioChunks, {
                        type: mediaRecorder.mimeType || "audio/webm",
                    });

                    if (audioBlob.size === 0) {
                        console.log("No audio recorded.");
                        return;
                    }

                    const arrayBuffer = await audioBlob.arrayBuffer();

                    const result = await window.electronAPI.sendAudioForTranscription(
                        arrayBuffer,
                        audioBlob.type
                    );

                    console.log("ELECTRON AUDIO RESULT:", result);

                    if (!aborted && result?.success && result?.transcript) {
                        const transcript = result.transcript.toLowerCase().trim();
                        console.log("VOICE COMMAND:", transcript);

                        if (transcript) {
                            await handleCommandRef.current?.(transcript);
                        }
                    }
                } catch (error) {
                    console.error("TRANSCRIPTION ERROR:", error);
                } finally {
                    resetSession();
                }
            };

            mediaRecorder.start();
        } catch (error) {
            console.error("MIC RECORDING ERROR:", error);
            clearTimers();
            closeAudioContext(audioCtx);
            stopStreamTracks(stream);
            resetSession();
        }
    }, [setListeningSafe]);

    // Browser extension microphone listener
    useEffect(() => {
        const handleBrowserMic = (event) => {
            if (event.data?.source !== "jarvis-extension") return;

            if (event.data?.type === "START_BROWSER_MIC") {
                console.log("JARVIS → BROWSER MIC START");
                startListening();
            }
        };

        window.addEventListener("message", handleBrowserMic);
        return () => window.removeEventListener("message", handleBrowserMic);
    }, [startListening]);

    // Electron global shortcut listeners
    useEffect(() => {
        console.log("GLOBAL MIC LISTENER LOADED");

        const api = window.electronAPI;
        if (!api) return;

        const cleanups = [];

        if (typeof api.onStartBrowserMic === "function") {
            const cleanup = api.onStartBrowserMic(() => {
                console.log("GLOBAL SHORTCUT → BROWSER MIC");
                startListening();
            });
            if (typeof cleanup === "function") cleanups.push(cleanup);
        }

        if (typeof api.onStartElectronMic === "function") {
            const cleanup = api.onStartElectronMic(() => {
                console.log("GLOBAL SHORTCUT → ELECTRON MIC");
                startElectronRecording();
            });
            if (typeof cleanup === "function") cleanups.push(cleanup);
        }

        return () => {
            cleanups.forEach((fn) => fn());
        };
    }, [startListening, startElectronRecording]);

    return {
        isListening,
        startListening,
        startElectronRecording,
    };
}