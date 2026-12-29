import { useState, useRef, useEffect, useCallback } from "react";
import { askGemini, askGeminiWithRetry } from "./gemini";
import { getWeather } from "./weather";
import { askGroq } from "./groq";
//import { searchWeb } from "./search";
import { searchAndSummarize } from "./Search";

import ParticlesBackground from "./components/ParticlesBackground";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import ChatPanel from "./components/ChatPanel";
import InputBar from "./components/InputBar";
import SystemMonitor from "./components/SystemMonitor";
import QuickCommands from "./components/QuickCommands";
import AICore from "./components/AICore";
import { getWikipediaData } from "./wikipedia";
import { detectIntent } from "./brain/brain";
import { handleBrowserCommand } from "./agents/browserAgent";
import { decideWebsite } from "./agents/decisionAgent";
import { handleShoppingCommand } from "./agents/shoppingAgent";
import { getShoppingRecommendation } from "./agents/shoppingAI";
import { handleJobCommand } from "./agents/jobAgent";
import { getJobRecommendation } from "./agents/jobAI";
import { routeCommand } from "./agents/agentRouter";
import { handleMemoryCommand } from "./agents/memoryAgent";
import { handleReminderCommand } from "./agents/reminderAgent";
import { scheduleReminder } from "./agents/reminderAgent";
import { saveNote, getNotes, deleteNote } from "./agents/notesAgent";
import { handleNotesCommand } from "./agents/notesAgent";
import { handlePhoneCommand } from "./agents/phoneAgent";

//new start----------------
import {
  needsWebSearch,
  normalizeCommand,
  isProjectOpenCommand
} from "./utils/commandParser";
import { useSystemMonitor } from "./hooks/useSystemMonitor";
import { useVoiceRecognition } from "./hooks/useVoiceRecognition";
import { useChatMessages } from "./hooks/useChatMessages";
import {
  parseProjectStructure,
  detectOpenIntent,
  detectApp,
} from "./utils/projectCommandParser";
import { useCurrentProject } from "./hooks/useCurrentProject";
import { usePendingCall } from "./hooks/usePendingCall";
import { useChatScroll } from "./hooks/useChatScroll";

function App() {
  const { clock, ramInfo, diskInfo } = useSystemMonitor();
  const [command, setCommand] = useState("");
  const [input, setInput] = useState("");
  const chatRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [activeNav, setActiveNav] = useState("home");
  const {
    messages,
    setMessages,
    speak,
    addJarvisMessage,
    addRichMessage,
    addWeatherMessage,
    downloadChat,
  } = useChatMessages();
  const { currentProject, setCurrentProject } = useCurrentProject();
  const {
    pendingCall,
    pendingCallRef,
    setPendingCall,
    setPendingCallSafe,
  } = usePendingCall();
  useChatScroll(chatRef, messages, loading);


  const isCreateCommand = (cmd) => {
    return (
      cmd.includes("create") ||
      cmd.includes("banao") ||
      cmd.includes("bana") ||
      cmd.includes("banado")
    );
  };

  const handleCommand = async (text) => {

    console.log(
      "RAW TEXT RECEIVED:",
      JSON.stringify(text)
    );
    const intent = detectIntent(text);

    console.log(intent);
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random(),
        sender: "user",
        text: text,
      },
    ]);
    const cmd = normalizeCommand(text);


    setCommand(cmd);
    const memoryResult = handleMemoryCommand(text);
    const browserResult = handleBrowserCommand(text);
    const shoppingResult = handleShoppingCommand(text);
    const jobResult = handleJobCommand(text);
    const reminderResult = handleReminderCommand(text);
    const notesResult = handleNotesCommand(text);
    const phoneResult = handlePhoneCommand(text);
    const iselectron = !!window.electronAPI;

    console.log("NORMALIZED COMMAND:", cmd);
    console.log("CURRENT PROJECT:", currentProject);


    // ==========================================
    // CALL CONFIRMATION
    // ==========================================

    if (pendingCall) {

      const answer = cmd
        .trim()
        .replace(/[.,!?]+$/g, "");

      console.log("PENDING CALL:", pendingCall);
      console.log("USER ANSWER:", answer);

      if (
        answer === "yes" ||
        answer === "yeah" ||
        answer === "yep" ||
        answer === "confirm" ||
        answer === "sure"
      ) {

        console.log("YES DETECTED");
        const contactToCall = pendingCall;


        console.log("SENDING DIRECT CALL");
        setPendingCall(null);

        const result =
          await window.electronAPI.sendPhoneCommand({
            action: "direct_call",
            contactName: contactToCall
          });

        console.log(
          "DIRECT CALL RESULT:",
          result
        );

        return;
      }


      if (
        answer === "no" ||
        answer === "nope" ||
        answer === "cancel"
      ) {

        setPendingCall(null);

        console.log(
          "Call cancelled"
        );

        return;
      }
    } else if (phoneResult) {

      console.log(
        "PHONE AGENT RESULT:",
        JSON.stringify(phoneResult, null, 2)
      );
      // CALL REQUEST → ASK FOR CONFIRMATION

      if (phoneResult.action === "call_contact") {

        const contactName =
          phoneResult.contactName;

        // Contact ko temporarily remember karo
        setPendingCall(contactName);

        const confirmationMessage =
          `Do you want me to call ${contactName}?`;

        console.log(
          "CALL CONFIRMATION:",
          confirmationMessage
        );


        // Jarvis voice me confirmation bolega
        const speech =
          new SpeechSynthesisUtterance(
            confirmationMessage
          );

        window.speechSynthesis.speak(speech);


        // Chat me bhi message show hoga
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: "jarvis",
            text: confirmationMessage,
          },
        ]);
        return;
      }

      const result =
        await window.electronAPI.sendPhoneCommand(
          phoneResult
        );

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          text: result.success
            ? phoneResult.message
            : `Phone command failed: ${result.message}`,
        },
      ]);

      return;
    } else if (memoryResult) {

      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          type: "text",
          text: memoryResult.message
        }
      ]);

      return;
    } else if (reminderResult) {

      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          type: "text",
          text: ` Reminder set for ${reminderResult.time} ${reminderResult.unit}.`
        }
      ]);

      scheduleReminder(reminderResult, (data) => {


        if (Notification.permission === "granted") {

          new Notification(" Jarvis Reminder", {
            body: data.message

          });
          speak(data.message);

        }

        setMessages(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: "jarvis",
            type: "text",
            text: data.message
          }
        ]);

      });

      return;
    } else if (notesResult) {

      // Show Notes
      if (notesResult.notes) {

        const allNotes = notesResult.notes.length
          ? notesResult.notes
            .map((note, index) => `${index + 1}. ${note}`)
            .join("\n")
          : "No notes found.";

        setMessages(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: "jarvis",
            type: "text",
            text: ` Your Notes\n\n${allNotes}`
          }
        ]);

        return;
      }

      // Save/Delete Message
      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          type: "text",
          text: notesResult.message
        }
      ]);

      return;

    } else if (shoppingResult) {

      let aiResult = null;

      try {

        aiResult = await getShoppingRecommendation(
          shoppingResult.category,
          shoppingResult.budget
        );

        console.log(aiResult);

      } catch (error) {

        console.error(
          "Shopping AI unavailable:",
          error
        );

      }

      window.open(
        shoppingResult.amazonUrl,
        "_blank"
      );

      window.open(
        shoppingResult.flipkartUrl,
        "_blank"
      );

      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          type: "shopping",

          category: shoppingResult.category,
          budget: shoppingResult.budget,

          recommendations: aiResult?.products ?? [],

          text: `Searching best ${shoppingResult.category}`
        }
      ]);

      return;
    }
    else if (jobResult) {

      let aiResult = null;

      try {

        aiResult = await getJobRecommendation(
          jobResult.role,
          jobResult.location
        );

      } catch (error) {

        console.error(
          "Job AI unavailable:",
          error
        );

      }

      console.log(aiResult);

      window.open(jobResult.linkedInUrl, "_blank");
      window.open(jobResult.naukriUrl, "_blank");
      window.open(jobResult.indeedUrl, "_blank");

      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          type: "job",

          role: jobResult.role,
          location: jobResult.location,

          aiData: aiResult
        }
      ]);

      return;
    } else if (
      cmd.includes("open youtube") &&
      /\b(search|find)\b/i.test(cmd)
    ) {
      const match = cmd.match(
        /\b(?:search|find)\s+(.+?)(?:\s+on\s+youtube)?$/i
      );

      const query = match?.[1]?.trim();

      if (query) {
        const url =
          `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

        window.open(url, "_blank");
        speak(`Searching ${query} on YouTube`);

        addJarvisMessage(`Searching ${query} on YouTube`);
      } else {
        window.open("https://www.youtube.com", "_blank");
      }

      return;
    }

    else if (
      /\byoutube\b/i.test(cmd) &&
      /\b(open|kholo|khol|launch|start)\b/i.test(cmd)
    ) {
      window.open("https://www.youtube.com/", "_blank");

      speak("Opening YouTube");
      addJarvisMessage("Opening YouTube");

      return;
    } // OPEN GOOGLE AND SEARCH
    else if (
      cmd.includes("open google") &&
      /\b(search|find)\b/i.test(cmd)
    ) {
      const match = cmd.match(
        /\b(?:search|find)\s+(.+?)(?:\s+on\s+google)?$/i
      );

      const query = match?.[1]?.trim();

      if (query) {
        const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;

        window.open(url, "_blank");

        speak(`Searching ${query} on Google`);
        addJarvisMessage(`Searching ${query} on Google`);
      } else {
        window.open("https://www.google.com", "_blank");
      }

      return;
    }
    else if (
      /\bgoogle\b/i.test(cmd) &&
      /\b(open|kholo|khol|launch|start)\b/i.test(cmd)
    ) {
      window.open("https://www.google.com/", "_blank");

      speak("Opening Google");
      addJarvisMessage("Opening Google");

      return;
    } else if (cmd.includes("open github")) {
      speak("Open GitHub");
      window.open("https://github.com", "_blank");
    }
    // leetcode problem open 
    else if (/\b(leetcode|leet code|lead code)\b/i.test(cmd)) {

      const match = cmd.match(
        /\b(?:problem|question|number|no)\s*(?:number|no)?\s*(\d+)\b/i
      );

      const problemNumber = match?.[1];

      if (problemNumber) {

        const url = `https://lcid.cc/${problemNumber}`;

        window.open(url, "_blank");

        speak(`Opening LeetCode problem ${problemNumber}`);
        addJarvisMessage(`Opening LeetCode problem ${problemNumber}`);

      } else {

        window.open("https://leetcode.com/", "_blank");

        speak("Opening LeetCode");
        addJarvisMessage("Opening LeetCode");
      }

      return;
    }
    else if (cmd.includes("open leetcode")) {
      speak("Open LeetCode");
      window.open("https://leetcode.com/u/rakheebshaikh906/", "_blank");
    } else if (cmd.includes("linkdin")) {
      speak("Open linkdin");
      window.open("https://www.linkedin.com/in/rakheeb-shaikh-54830b380", "_blank");
    } else if (cmd.includes("open flipkart")) {
      speak("open flipkart");
      window.open("https://www.flipkart.com/", "_blank");
    } else if (cmd.includes("open amazon")) {
      speak("open amazon");
      window.open("https://www.amazon.in/", "_blank");

    }
    else if (
      isProjectOpenCommand(cmd) &&
      (
        cmd.includes("project") ||
        cmd.includes("project kholo") ||
        cmd.includes("project khol")
      )
    ) {

      // "create project xyz"
      // "create a project xyz"
      const match = cmd.match(/(?:open|khol|kholo)\s+([a-zA-Z0-9_-]+)\s+project/i) ||
        cmd.match(/([a-zA-Z0-9_-]+)\s+project\s+(?:khol|kholo)/i);

      if (!match) {
        addJarvisMessage("Please tell me the project name.");
        speak("Please tell me the project name.");
        return;
      }

      const projectName = match[1];

      const structure = parseProjectStructure(cmd);

      const projectData = {
        projectName: projectName,
        folders: structure.folders,
        files: structure.files
      };
      // Natural Hinglish folder + file command

      const naturalFolderMatch = cmd.match(
        /(?:andar|inside)\s+([a-zA-Z0-9_-]+)\s+(?:ka|ki)\s+(?:ek\s+)?folder\s+(?:banao|bana|create)/i
      );

      if (naturalFolderMatch) {

        const folderName = naturalFolderMatch[1];

        if (!projectData.folders.includes(folderName)) {
          projectData.folders.push(folderName);
        }
      }


      const naturalFileMatch = cmd.match(
        /([a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?)\s+(?:ki|ka)\s+file\s+(?:banao|bana|create)/i
      );

      if (naturalFileMatch) {

        const fileName = naturalFileMatch[1];

        const folderMatch = cmd.match(
          /([a-zA-Z0-9_-]+)\s+ke\s+folder\s+me/i
        );

        if (folderMatch) {

          const folderName = folderMatch[1];

          projectData.files.push(
            `${folderName}/${fileName}`
          );
        }
      }

      try {

        addJarvisMessage(
          `Creating project ${projectName}...`
        );

        speak(
          `Creating project ${projectName}`
        );

        const result =
          await window.electronAPI?.createProject(
            projectData
          );

        if (result?.success) {

          setCurrentProject({
            name: projectName,
            path: result.path
          });

          addJarvisMessage(
            `Project ${projectName} created successfully.`
          );

          speak(
            `Project ${projectName} created successfully.`
          );
        }

      } catch (error) {

        console.error(
          "Project creation failed:",
          error
        );

        addJarvisMessage(
          "I couldn't create the project."
        );

        speak(
          "I couldn't create the project."
        );
      }
    }
    else if (
      cmd.includes("open") &&
      cmd.includes("project")
    ) {

      const match = cmd.match(
        /open\s+([a-zA-Z0-9_-]+)\s+project/i
      );

      if (!match) {
        addJarvisMessage(
          "Please tell me which project to open."
        );
        speak(
          "Please tell me which project to open."
        );
        return;
      }

      const projectName = match[1];

      try {

        addJarvisMessage(
          `Opening project ${projectName}...`
        );

        speak(
          `Opening project ${projectName}`
        );

        const result =
          await window.electronAPI?.openProject(
            projectName
          );

        if (result?.success) {

          setCurrentProject({
            name: result.name,
            path: result.path
          });

          addJarvisMessage(
            `Project ${projectName} opened successfully.`
          );

          speak(
            `Project ${projectName} opened successfully.`
          );

        } else {

          addJarvisMessage(
            result?.message ||
            `Project ${projectName} was not found.`
          );

          speak(
            result?.message ||
            `Project ${projectName} was not found.`
          );
        }

      } catch (error) {

        console.error(
          "Open project failed:",
          error
        );

        addJarvisMessage(
          "I couldn't open the project."
        );

        speak(
          "I couldn't open the project."
        );
      }
    }
    else if (
      cmd.includes("create folder") ||
      cmd.includes("create folders") ||
      cmd.includes("create file") ||
      cmd.includes("create files") ||
      cmd.includes("folders") ||
      cmd.includes("files") ||
      cmd.includes("inside")
    ) {

      if (!currentProject) {
        addJarvisMessage(
          "Please create a project first."
        );
        speak(
          "Please create a project first."
        );
        return;
      }

      const projectData = {
        projectPath: currentProject.path,

        folders: [],
        files: []
      };

      // Detect folders
      const folderRegex =
        /(?:create|with|banao|bana)\s+([a-zA-Z0-9_-]+(?:\s+(?:and|aur)\s+[a-zA-Z0-9_-]+)*)\s+(?:folders?|folder)/i;
      const folderMatch = cmd.match(folderRegex);

      if (folderMatch) {

        const folderNames = folderMatch[1]
          .split(/\s+and\s+/i)
          .map(folder => folder.trim())
          .filter(Boolean);

        projectData.folders.push(...folderNames);
      }


      // Detect files with "inside folder"
      const fileRegex =
        /([a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?)\s+(?:(js|jsx|ts|tsx|java|py|html|css|json)\s+)?(?:inside|andar|me)\s+([a-zA-Z0-9_-]+)/gi;
      console.log("COMMAND:", cmd);

      let fileMatch;

      while ((fileMatch = fileRegex.exec(cmd)) !== null) {

        const fileName =
          fileMatch[2]
            ? `${fileMatch[1]}.${fileMatch[2]}`
            : fileMatch[1];

        const folderName = fileMatch[3];

        projectData.files.push(
          `${folderName}/${fileName}`
        );
      }

      try {

        addJarvisMessage(
          `Creating files inside ${currentProject.name}...`
        );

        speak(
          `Creating files inside ${currentProject.name}`
        );

        const result =
          await window.electronAPI?.createFiles(
            projectData
          );

        if (result?.success) {

          addJarvisMessage(
            "Files created successfully."
          );

          speak(
            "Files created successfully."
          );
        }

      } catch (error) {

        console.error(
          "File creation failed:",
          error
        );

        addJarvisMessage(
          "I couldn't create the files."
        );

        speak(
          "I couldn't create the files."
        );
      }
    }
    else if (detectOpenIntent(cmd)) {

      const app = detectApp(cmd);

      if (app === "calculator") {

        addJarvisMessage("Opening Calculator...");
        speak("Opening Calculator");
        window.electronAPI?.openApp("calculator");

      }

      else if (app === "notepad") {

        addJarvisMessage("Opening Notepad...");
        speak("Opening Notepad");
        window.electronAPI?.openApp("notepad");

      }

      else if (app === "vscode") {

        addJarvisMessage("Opening VS Code...");
        speak("Opening VS Code");
        window.electronAPI?.openApp("vscode");

      }

      else if (app === "chrome") {

        addJarvisMessage("Opening Chrome...");
        speak("Opening Chrome");
        window.electronAPI?.openApp("chrome");

      }

      else if (app === "explorer") {

        addJarvisMessage("Opening File Explorer...");
        speak("Opening File Explorer");
        window.electronAPI?.openApp("file explorer");

      }

      else if (app === "spotify") {

        addJarvisMessage("Opening Spotify...");
        speak("Opening Spotify");
        window.electronAPI?.openApp("spotify");

      }

      else {

        addJarvisMessage("I couldn't identify the application.");
        speak("I couldn't identify the application.");

      }
    } else if (browserResult) {
      window.open(browserResult.url, "_blank");

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          type: "browser",

          website: browserResult.website,
          action: browserResult.action,
          query: browserResult.query,

          text: browserResult.message,
        },
      ]);
      return;
    } else if (cmd.includes("hello jarvis")) {
      const hour = new Date().getHours();
      let greeting = "Hello Rakheeb";
      if (hour < 12) greeting = "Good Morning Rakheeb";
      else if (hour < 18) greeting = "Good Afternoon Rakheeb";
      else greeting = "Good Evening Rakheeb";

      addJarvisMessage(`${greeting}! How can I help you today?`);
      speak(`${greeting}! How can I help you today?`);
    } else if (cmd.includes("good morning")) {
      addJarvisMessage("Good Morning Rakheeb! Have a productive coding day.");
      speak("Good Morning Rakheeb! Have a productive coding day.");
    } else if (cmd.includes("show time")) {
      addJarvisMessage(new Date().toLocaleTimeString());
      speak(`The current time is ${new Date().toLocaleTimeString()}`);
    } else if (cmd.includes("show date")) {
      addJarvisMessage(new Date().toDateString());
      speak(`The current date is ${new Date().toDateString()}`);
    } else if (cmd.includes("jarvis check bp")) {

      const bp = Math.floor(Math.random() * 41) + 80;

      const msg = `Your blood pressure reading is ${bp}.`;

      speak(msg);

      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "jarvis",
          text: msg
        }
      ]);

      return;
    } else if (cmd.includes("now tell me about virat kohli")) {
      const msg =
        "Virat Kohli is an Indian cricketer and former captain of the Indian national team. He is one of the most successful batsmen in the history of cricket.";
      addJarvisMessage(msg);
      speak(msg);
    } else if (cmd.includes("what is the weather today")) {
      const msg = "The weather is sunny with a high of 35°C and a low of 25°C.";
      addJarvisMessage(msg);
      speak(msg);
    } else if (cmd.includes("can you tell about myself")) {
      const msg =
        "your name is shaikh abdul rakheeb you are a passionate software developer with expertise in software development and a keen interest in AI technologies.";
      addJarvisMessage(msg);
      speak(msg);
    } else if (cmd.startsWith("my name is")) {
      const name = text.replace(/my name is/i, "").trim();
      localStorage.setItem("userName", name);
      const msg = `Okay, I will remember that your name is ${name}`;
      addJarvisMessage(msg);
      speak(msg);
    } else if (cmd.includes("what is my name")) {
      const savedName = localStorage.getItem("userName");
      if (savedName) {
        addJarvisMessage(`Your name is ${savedName}`);
        speak(`Your name is ${savedName}`);
      } else {
        addJarvisMessage("I don't know your name yet.");
        speak("I don't know your name yet.");
      }
    } else if (cmd.startsWith("remember that")) {
      const memory = text.replace(/remember that/i, "").trim();
      let memories = JSON.parse(localStorage.getItem("memories")) || {};
      const parts = memory.split(" is ");

      if (parts.length >= 2) {
        const key = parts[0].trim().toLowerCase();
        const value = parts.slice(1).join(" is ").trim();
        memories[key] = value;
        localStorage.setItem("memories", JSON.stringify(memories));

        addJarvisMessage(`Okay, I'll remember that ${key} is ${value}`);
        speak(`Okay, I'll remember that ${key} is ${value}`);
      }
    } else if (cmd.startsWith("what is my")) {

      const key = ("my " + cmd
        .replace("what is my", "")
        .replace("?", "")
        .trim())
        .toLowerCase();

      const memories =
        JSON.parse(localStorage.getItem("memories")) || {};

      if (memories[key]) {

        addJarvisMessage(
          `Your ${key.replace("my ", "")} is ${memories[key]}`
        );

        speak(
          `Your ${key.replace("my ", "")} is ${memories[key]}`
        );

      } else {

        addJarvisMessage(
          `I don't know your ${key.replace("my ", "")} yet.`
        );

        speak(
          `I don't know your ${key.replace("my ", "")} yet.`
        );
      }
    } else if (cmd.includes("weather in")) {
      try {
        const city = text.toLowerCase().replace("weather in", "").trim();
        const weatherData = await getWeather(city);

        addWeatherMessage(weatherData, city);
        speak(
          `${city} temperature is ${weatherData.current.temp_c}°C with ${weatherData.current.condition.text}`
        );
      } catch (error) {
        console.error("Weather Error:", error);
        addJarvisMessage("Unable to fetch weather data.");
      }
    } else if (intent === "wiki") {

      try {

        setLoading(true);

        let query = text
          .replace(/^who is/i, "")


          .replace(/^information about/i, "")
          .replace(/^show me/i, "")

          .trim();

        const wiki = await getWikipediaData(query);

        if (wiki) {

          addRichMessage({
            title: wiki.title,
            summary: wiki.summary,
            image: wiki.image,
            website: wiki.wikipedia,
          });

          speak(`Here is information about ${wiki.title}`);

        } else {

          throw new Error("Wikipedia page not found");

        }

      } catch (error) {

        console.log("Wikipedia not found. Falling back to AI...");

        const recentHistory = messages
          .slice(-4)
          .map((msg) => ({
            role: msg.sender === "user" ? "user" : "assistant",
            text: msg.text || "",
          }));

        const answer = await askGroq(text, recentHistory);

        addJarvisMessage(answer);

        speak(answer);

      } finally {

        setLoading(false);

      }
    } else if (
      needsWebSearch(text)
    ) {

      try {

        setLoading(true);

        const answer = await searchAndSummarize(text);

        addJarvisMessage(answer);



      } catch (err) {

        console.error(err);

        addJarvisMessage(
          "Unable to search the internet."
        );
        setLoading(false);

      }

    }
    else {
      const recentHistory = messages
        .slice(-4)
        .map((msg) => ({
          role: msg.sender === "user" ? "user" : "assistant",
          text: msg.text || "",
        }));

      try {

        setLoading(true);

        const answer = await askGeminiWithRetry(text, recentHistory);

        addJarvisMessage(answer);
        speak(answer);

      } catch (error) {

        console.log("Gemini Failed. Switching to Groq...");

        try {

          const answer = await askGroq(text, recentHistory);

          addJarvisMessage(answer);


        } catch (groqError) {

          console.error("GROQ ERROR:", groqError);

          addJarvisMessage("Both AI services are currently unavailable.");
        }

      } finally {

        setLoading(false);

      }
    }
  };
  const {
    isListening,
    startListening,
    startElectronRecording,
  } = useVoiceRecognition(handleCommand);

  const handleSend = useCallback(() => {
    if (!input.trim()) return;
    handleCommand(input);
    setInput("");
  }, [input]);

  const handleQuickCommand = (text) => {
    if (text.endsWith("[text]") || text.trim() === "remember that") {
      setInput("remember that ");
      return;
    }
    handleCommand(text);
  };

  const isElectron = navigator.userAgent
    .toLowerCase()
    .includes('electron');




  return (
    <div
      className="h-screen overflow-hidden relative p-4 md:p-5"
      style={{ background: "var(--jarvis-bg)" }}
    >
      <ParticlesBackground />
      <div className="relative z-10 max-w-[1400px] mx-auto h-full flex flex-col">
        <div className="shrink-0">
          <Header messageCount={messages.length} time={clock} />
        </div>

        <div className="flex flex-col lg:flex-row gap-5 flex-1 min-h-0 overflow-hidden mt-5">
          <div className="no-scrollbar overflow-y-auto min-h-0 lg:shrink-0">
            <Sidebar
              activeId={activeNav}
              onSelect={setActiveNav}
              onCommand={handleCommand}
              lastCommand={command || "awaiting input"}
            />
          </div>

          <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            <ChatPanel messages={messages} loading={loading} chatRef={chatRef} />

            <InputBar
              input={input}
              setInput={setInput}
              onSend={handleSend}

              onMic={
                isElectron
                  ? startElectronRecording
                  : startListening
              }

              isListening={isListening}
              onDownload={downloadChat}
            />
          </div>

          <div className="no-scrollbar flex flex-col gap-3 w-full lg:w-72 shrink-0 min-h-0 overflow-y-auto">
            <SystemMonitor
              ramInfo={ramInfo}
              diskInfo={diskInfo}
            />
            <QuickCommands onRun={handleQuickCommand} />
            <AICore />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;