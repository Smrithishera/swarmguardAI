import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, Video, VideoOff, MessageSquare, Zap, ShieldAlert, Radio, Loader2, Key, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { GoogleGenAI, Modality, ThinkingLevel, LiveServerMessage } from "@google/genai";
import { AlertType } from '../types';

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface LiveAgentPanelProps {
  activeAlert: AlertType;
  onCommand: (command: string) => void;
}

export const LiveAgentPanel: React.FC<LiveAgentPanelProps> = ({ activeAlert, onCommand }) => {
  const [isActive, setIsActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [response, setResponse] = useState('');
  const [mode, setMode] = useState<'safety' | 'logistics' | 'security'>('safety');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [isGeneratingNeural, setIsGeneratingNeural] = useState(false);
  const [lastBase64, setLastBase64] = useState<string | null>(null);
  const [isResolvingVisually, setIsResolvingVisually] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageExplanation, setImageExplanation] = useState('');
  const [brailleExplanation, setBrailleExplanation] = useState('');
  const [loadingMessage, setLoadingMessage] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isGeneratingStream, setIsGeneratingStream] = useState(false);
  const [streamMessages, setStreamMessages] = useState<string[]>([]);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [language, setLanguage] = useState('en-US');
  const [isTranslationMode, setIsTranslationMode] = useState(false);
  const [targetLanguage, setTargetLanguage] = useState('es-ES');
  const [isHighPerformance, setIsHighPerformance] = useState(true);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [liveSession, setLiveSession] = useState<any>(null);
  const [isLiveConnecting, setIsLiveConnecting] = useState(false);
  const [isVisionEnabled, setIsVisionEnabled] = useState(false);

  const languages = [
    { code: 'en-US', name: 'English', label: 'EN' },
    { code: 'es-ES', name: 'Spanish', label: 'ES' },
    { code: 'fr-FR', name: 'French', label: 'FR' },
    { code: 'de-DE', name: 'German', label: 'DE' },
    { code: 'it-IT', name: 'Italian', label: 'IT' },
    { code: 'pt-BR', name: 'Portuguese', label: 'PT' },
    { code: 'ja-JP', name: 'Japanese', label: 'JP' },
    { code: 'ko-KR', name: 'Korean', label: 'KO' },
    { code: 'zh-CN', name: 'Chinese', label: 'ZH' },
    { code: 'ru-RU', name: 'Russian', label: 'RU' },
    { code: 'hi-IN', name: 'Hindi', label: 'HI' },
    { code: 'ta-IN', name: 'Tamil', label: 'TA' },
    { code: 'ar-SA', name: 'Arabic', label: 'AR' },
  ];
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioQueueRef = useRef<Int16Array[]>([]);
  const isPlayingRef = useRef(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const waveformRef = useRef<HTMLDivElement>(null);

  // Initialize AudioContext on first user interaction
  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
  };

  // Gemini Live API Implementation
  useEffect(() => {
    if (!isLiveMode || !liveSession || !isVisionEnabled) return;

    const interval = setInterval(() => {
      const canvas = document.querySelector('canvas');
      if (canvas) {
        const base64 = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
        liveSession.sendRealtimeInput({
          media: {
            data: base64,
            mimeType: 'image/jpeg'
          }
        });
      }
    }, 1000); // Send frame every second

    return () => clearInterval(interval);
  }, [isLiveMode, liveSession, isVisionEnabled]);

  const connectLive = async () => {
    if (liveSession) {
      liveSession.close();
      setLiveSession(null);
      stopMic();
      return;
    }

    setIsLiveConnecting(true);
    setResponse("Connecting to Gemini Live...");
    
    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API_KEY_MISSING");

      const ai = new GoogleGenAI({ apiKey });
      initAudioContext();

      const session = await ai.live.connect({
        model: "gemini-2.5-flash-native-audio-preview-09-2025",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: "You are SwarmGuard, a warehouse AI. You help manage logistics robots. Be concise and professional. You can see the warehouse state via the frames I send.",
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            console.log("[Live] Session opened");
            setIsLiveConnecting(false);
            setIsLiveMode(true);
            setResponse("Live Link Established. Speak naturally.");
            startMic(session);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle Audio Output
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
              const binaryString = atob(base64Audio);
              const bytes = new Uint8Array(binaryString.length);
              for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
              }
              const pcmData = new Int16Array(bytes.buffer);
              audioQueueRef.current.push(pcmData);
              if (!isPlayingRef.current) {
                playNextInQueue();
              }
            }

            // Handle Interruption
            if (message.serverContent?.interrupted) {
              console.log("[Live] Interrupted");
              audioQueueRef.current = [];
              isPlayingRef.current = false;
            }

            // Handle Transcriptions
            if (message.serverContent?.modelTurn?.parts?.[0]?.text) {
              setResponse(prev => prev + " " + message.serverContent?.modelTurn?.parts?.[0]?.text);
            }
          },
          onclose: () => {
            console.log("[Live] Session closed");
            setIsLiveMode(false);
            setLiveSession(null);
            stopMic();
          },
          onerror: (err) => {
            console.error("[Live] Error:", err);
            setResponse("Live Link Error: " + err.message);
            setIsLiveConnecting(false);
          }
        }
      });

      setLiveSession(session);
    } catch (error: any) {
      console.error("Live connection failed:", error);
      setResponse("Failed to initiate Live Link.");
      setIsLiveConnecting(false);
    }
  };

  const startMic = async (session: any) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      
      const source = audioContextRef.current!.createMediaStreamSource(stream);
      const processor = audioContextRef.current!.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        // Downsample/Convert to 16bit PCM 16kHz
        // For simplicity in this environment, we'll send the raw buffer if it matches or use a simple converter
        const pcmData = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          pcmData[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7FFF;
        }
        
        const base64Data = btoa(String.fromCharCode(...new Uint8Array(pcmData.buffer)));
        session.sendRealtimeInput({
          media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
        });
      };

      source.connect(processor);
      processor.connect(audioContextRef.current!.destination);
    } catch (err) {
      console.error("Mic access failed:", err);
    }
  };

  const stopMic = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(t => t.stop());
      micStreamRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
  };

  const playNextInQueue = () => {
    if (audioQueueRef.current.length === 0 || !audioContextRef.current) {
      isPlayingRef.current = false;
      return;
    }

    isPlayingRef.current = true;
    const pcmData = audioQueueRef.current.shift()!;
    const buffer = audioContextRef.current.createBuffer(1, pcmData.length, 16000);
    const channelData = buffer.getChannelData(0);
    
    for (let i = 0; i < pcmData.length; i++) {
      channelData[i] = pcmData[i] / 0x7FFF;
    }

    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);
    source.onended = () => playNextInQueue();
    source.start();
  };

  // Helper to generate a stream of neural observations using Gemini
  const generateNeuralStream = async () => {
    setIsGeneratingStream(true);
    setResponse("Synthesizing swarm intelligence stream...");
    
    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API_KEY_MISSING");

      const ai = new GoogleGenAI({ apiKey });
      const result = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Generate 5 very short, professional, and futuristic logistics robot observations (max 10 words each). Language: ${language}. Example: 'Sector 7 throughput optimized by 14 percent.' Return as a simple list.`,
        config: {
          systemInstruction: `You are a swarm intelligence mediator. Output only the 5 observations in ${language}, one per line, no numbers.`,
        }
      });

      const observations = result.text?.split('\n').filter(line => line.trim().length > 0).slice(0, 5) || [];
      setStreamMessages(observations);
      
      // Speak them sequentially
      for (const msg of observations) {
        setResponse(msg);
        await speak(msg);
        await new Promise(resolve => setTimeout(resolve, 500)); // Short pause between
      }
    } catch (error: any) {
      console.error("Stream generation failed:", error);
      setResponse("Failed to connect to neural stream.");
    } finally {
      setIsGeneratingStream(false);
    }
  };

  // Helper to play audio from text using browser-native Speech Synthesis (Free, no quota)
  const speak = (text: string, langOverride?: string) => {
    if (!text) return;
    
    const currentLang = langOverride || language;
    console.log(`[SwarmGuard] Announcing in ${currentLang}: "${text}"`);
    
    // Stop any current speech
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume(); // Fix for engine getting stuck
    setAudioError(null);
    setIsSpeaking(true);

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = currentLang;
    
    // Improved voice selection logic
    const voices = window.speechSynthesis.getVoices();
    
    const findVoice = () => {
      const availableVoices = window.speechSynthesis.getVoices();
      // 1. Try to find an exact match for the language code with a high-quality name
      let voice = availableVoices.find(v => 
        v.lang === currentLang && 
        (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Premium'))
      );

      // 2. Try to find any match for the exact language code
      if (!voice) {
        voice = availableVoices.find(v => v.lang === currentLang);
      }

      // 3. Try to find a match for the language prefix (e.g., 'hi' for 'hi-IN')
      if (!voice) {
        const langPrefix = currentLang.split('-')[0];
        voice = availableVoices.find(v => v.lang.startsWith(langPrefix));
      }
      return voice;
    };

    const voice = findVoice();
    if (voice) {
      utterance.voice = voice;
    } else if (voices.length === 0) {
      // If voices aren't loaded yet, the browser will use the default for the lang property
      console.warn("SpeechSynthesis: No voices loaded yet, using default for lang:", currentLang);
    }

    utterance.pitch = 1.0;
    utterance.rate = 1.0;
    utterance.volume = 1.0;

    utterance.onend = () => {
      setIsSpeaking(false);
    };

    utterance.onerror = (event) => {
      console.error("SpeechSynthesis error:", event);
      setAudioError(`Speech Error: ${event.error}`);
      setIsSpeaking(false);
    };

    window.speechSynthesis.speak(utterance);
  };

  // Helper to convert text to Braille
  const toBraille = (text: string) => {
    const brailleMap: { [key: string]: string } = {
      'a': '⠁', 'b': '⠃', 'c': '⠉', 'd': '⠙', 'e': '⠑', 'f': '⠋', 'g': '⠛', 'h': '⠓', 'i': '⠊', 'j': '⠚',
      'k': '⠇', 'l': '⠸', 'm': '⠍', 'n': '⠝', 'o': '⠕', 'p': '⠏', 'q': '⠟', 'r': '⠗', 's': '⠎', 't': '⠞',
      'u': '⠥', 'v': '⠧', 'w': '⠺', 'x': '⠭', 'y': '⠽', 'z': '⠵', ' ': ' ', '.': '⠲', ',': '⠂', '!': '⠖',
      '0': '⠼⠚', '1': '⠼⠁', '2': '⠼⠃', '3': '⠼⠉', '4': '⠼⠙', '5': '⠼⠑', '6': '⠼⠋', '7': '⠼⠛', '8': '⠼⠓', '9': '⠼⠊'
    };
    return text.toLowerCase().split('').map(char => brailleMap[char] || char).join('');
  };

  useEffect(() => {
    const checkKey = async () => {
      if (window.aistudio) {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        setHasApiKey(hasKey);
      }
    };
    checkKey();
    
    // Prime speech synthesis
    window.speechSynthesis.getVoices();
  }, []);

  const handleOpenKeySelector = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  const generateLiveFeed = async (alertType: AlertType = 'NONE') => {
    setIsGeneratingNeural(true);
    setLoadingMessage("Capturing neural snapshot...");
    
    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API_KEY_MISSING");

      const ai = new GoogleGenAI({ apiKey });
      
      let prompt = 'A high-quality first-person view from a small logistics robot moving through a modern, clean warehouse with shelves and boxes. Cinematic lighting, 4k resolution.';
      
      if (alertType === 'INTRUSION') {
        prompt = 'A grainy security camera view of a dark warehouse aisle. A mysterious hooded figure is seen partially obscured behind a stack of crates. Red emergency lights flashing.';
      } else if (alertType === 'THERMAL') {
        prompt = 'A thermal imaging view of a logistics robot. The battery compartment is glowing bright white and red, indicating extreme heat. Heat ripples in the air.';
      } else if (alertType === 'SPILL') {
        prompt = 'A close-up view of a warehouse floor where a glowing green liquid has spilled from a cracked barrel. Warning tape in the background, steam rising.';
      } else if (alertType === 'DEADLOCK') {
        prompt = 'Two logistics robots facing each other in a narrow warehouse aisle, their status lights flashing red. Boxes are scattered around them.';
      } else if (alertType === 'OBSTACLE') {
        prompt = 'A large wooden crate has fallen off a shelf and is blocking a main warehouse thoroughfare. Debris is scattered around it.';
      } else if (alertType === 'BATTERY_LOW') {
        prompt = 'A close-up of a logistics robot with a low battery indicator flashing red on its side. It is moving slowly in a dimly lit aisle.';
      } else if (alertType === 'NETWORK_OFFLINE') {
        prompt = 'A security camera view of a warehouse with heavy digital static and glitch effects. Robots are seen frozen in place.';
      }

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              text: prompt,
            },
          ],
        },
      });

      let base64Image = '';
      let explanation = "A view from the robot's perspective showing the warehouse floor and organized shelving units.";

      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          base64Image = part.inlineData.data;
        } else if (part.text) {
          explanation = part.text;
        }
      }

      if (base64Image) {
        setLastBase64(base64Image);
        setImageUrl(`data:image/png;base64,${base64Image}`);
        
        // Get a localized description of the generated image
        try {
          const descResult = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: [
              { inlineData: { data: base64Image, mimeType: 'image/png' } },
              { text: `Describe this image in one short sentence (max 15 words) in the language: ${language}.` }
            ]
          });
          explanation = descResult.text || explanation;
        } catch (e) {
          console.warn("Failed to localize image explanation:", e);
        }

        setImageExplanation(explanation);
        setBrailleExplanation(toBraille(explanation.slice(0, 100) + "..."));
        
        const analysisPrefixes: { [lang: string]: string } = {
          'en-US': 'Visual analysis complete.',
          'es-ES': 'Análisis visual completo.',
          'fr-FR': 'Analyse visuelle terminée.',
          'de-DE': 'Visuelle Analyse abgeschlossen.',
          'it-IT': 'Analisi visiva completata.',
          'pt-BR': 'Análise visual concluída.',
          'ja-JP': '視覚分析が完了しました。',
          'ko-KR': '시각 분석이 완료되었습니다.',
          'zh-CN': '视觉分析完成。',
          'ru-RU': 'Визуальный анализ завершен.',
          'hi-IN': 'दृश्य विश्लेषण पूरा हुआ।',
          'ta-IN': 'காட்சி பகுப்பாய்வு முடிந்தது.',
          'ar-SA': 'اكتمل التحليل البصري.'
        };
        
        const prefix = analysisPrefixes[language] || analysisPrefixes['en-US'];
        speak(`${prefix} ${explanation}`);
      }
    } catch (error: any) {
      console.error("Neural snapshot failed:", error);
      
      // Fallback for Quota Exceeded
      if (error.message?.includes('429') || error.message?.includes('quota')) {
        const fallbackUrl = `https://picsum.photos/seed/${alertType}-${Date.now()}/800/600`;
        setImageUrl(fallbackUrl);
        const fallbackMsg = "Neural stream at capacity. Using cached satellite telemetry fallback.";
        setImageExplanation(fallbackMsg);
        setResponse(fallbackMsg);
        speak(fallbackMsg);
      } else {
        setResponse(`System Error: ${error.message || "Failed to generate neural snapshot."}`);
      }
    } finally {
      setIsGeneratingNeural(false);
    }
  };

  const handleVisualResolution = async () => {
    setIsResolvingVisually(true);
    setLoadingMessage("Executing visual correction...");
    
    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) return;

      const ai = new GoogleGenAI({ apiKey });
      
      // Generate the "Resolved" image
      let resolvedPrompt = 'A high-quality first-person view from a logistics robot. The warehouse aisle is now clear and safe. Clean warehouse environment, cinematic lighting.';
      if (activeAlert === 'OBSTACLE') resolvedPrompt = 'A warehouse aisle where a fallen crate has been moved to the side, leaving the path clear for robots. Cinematic lighting.';
      if (activeAlert === 'BATTERY_LOW') resolvedPrompt = 'A logistics robot connected to a glowing blue charging station in a clean warehouse. Status light is green.';
      if (activeAlert === 'NETWORK_OFFLINE') resolvedPrompt = 'A clear warehouse view with a glowing blue mesh network overlay, showing all robots connected and moving.';
      if (activeAlert === 'SPILL') resolvedPrompt = 'A warehouse floor that is now clean and dry, with a yellow "Clean" sign nearby. Robots moving safely.';
      if (activeAlert === 'THERMAL') resolvedPrompt = 'A logistics robot with a cool blue status light, moving through a ventilated warehouse aisle.';
      if (activeAlert === 'INTRUSION') resolvedPrompt = 'A secure warehouse sector with green status lights, showing no unauthorized personnel. Security robots patrolling.';

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              text: resolvedPrompt,
            },
          ],
        },
      });

      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          setImageUrl(`data:image/png;base64,${part.inlineData.data}`);
          setImageExplanation("Visual correction applied. Path is now clear and robots have resumed nominal operations.");
          break;
        }
      }
      
      // Actually trigger the simulation reset
      onCommand('RESOLVE');
    } catch (error: any) {
      console.error("Visual resolution failed:", error);
      if (error.message?.includes('429') || error.message?.includes('quota')) {
        const fallbackUrl = `https://picsum.photos/seed/resolved-${Date.now()}/800/600`;
        setImageUrl(fallbackUrl);
        setImageExplanation("Visual correction applied via satellite override. Path is now clear.");
        setResponse("Neural stream at capacity. Visual correction applied via satellite override.");
        onCommand('RESOLVE');
      }
    } finally {
      setIsResolvingVisually(false);
    }
  };

  // Real AI Voice Response using Gemini
  const handleAIResponse = async (input: string) => {
    if (!input.trim()) return;
    
    setResponse("Analyzing command...");
    setTranscript("AI is thinking...");
    setIsSpeaking(true);
    
    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API_KEY_MISSING");

      const ai = new GoogleGenAI({ apiKey });
      
      const isResolutionRequest = input.toLowerCase().includes('resolve') || 
                                  input.toLowerCase().includes('fix') || 
                                  input.toLowerCase().includes('clear');

      let contents: any;
      
      if (isResolutionRequest && lastBase64 && activeAlert !== 'NONE') {
        // Visual Reasoning: Send the image of the problem to the AI
        let problemDesc = "a deadlock between two robots";
        if (activeAlert === 'OBSTACLE') problemDesc = "a fallen crate blocking the main aisle";
        if (activeAlert === 'BATTERY_LOW') problemDesc = "a robot with a critical battery level";
        if (activeAlert === 'NETWORK_OFFLINE') problemDesc = "a network outage causing robot stagnation";
        if (activeAlert === 'SPILL') problemDesc = "a dangerous chemical spill on the floor";
        if (activeAlert === 'THERMAL') problemDesc = "a robot overheating or a fire hazard";
        if (activeAlert === 'INTRUSION') problemDesc = "an unauthorized person in a secure sector";

        contents = {
          parts: [
            { inlineData: { data: lastBase64, mimeType: 'image/png' } },
            { text: `You are SwarmGuard. This image shows ${problemDesc}. 
                     Based on this visual, provide a specific spatial solution to resolve the issue. 
                     Respond in ${language}. Keep it under 25 words.` }
          ]
        };
      } else {
        const prompt = isTranslationMode 
          ? `You are a translator. Translate the following text into ${languages.find(l => l.code === targetLanguage)?.name || 'the target language'}. 
             Input text: "${input}"
             Respond ONLY with the translated text. Do not include the original text or any explanations.`
          : `You are SwarmGuard, an advanced logistics AI assistant for a warehouse. 
             The user says: "${input}". 
             Provide a helpful, professional answer to their question or command. 
             IMPORTANT: Respond in the language associated with code: ${language}.`;
        contents = [{ parts: [{ text: prompt }] }];
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: contents,
        config: {
          thinkingConfig: {
            thinkingLevel: isHighPerformance ? ThinkingLevel.LOW : ThinkingLevel.HIGH
          }
        }
      });

      const aiMsg = response.text || "I'm processing your request.";
      
      if (isResolutionRequest && activeAlert !== 'NONE') {
        await handleVisualResolution();
      }

      setResponse(aiMsg);
      setTranscript(aiMsg);
      speak(aiMsg, isTranslationMode ? targetLanguage : language);
    } catch (error: any) {
      console.error("AI Response failed:", error);
      const fallbackMsg = "I'm monitoring the warehouse floor. I see no immediate hazards in your current field of view.";
      setResponse(fallbackMsg);
      speak(fallbackMsg);
    }
  };

  // Diagnostic beep to test local audio engine
  const playDiagnosticBeep = () => {
    try {
      initAudioContext();
      if (!audioContextRef.current) return;
      
      const oscillator = audioContextRef.current.createOscillator();
      const gainNode = audioContextRef.current.createGain();
      
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(440, audioContextRef.current.currentTime);
      gainNode.gain.setValueAtTime(0.1, audioContextRef.current.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioContextRef.current.currentTime + 0.5);
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContextRef.current.destination);
      
      oscillator.start();
      oscillator.stop(audioContextRef.current.currentTime + 0.5);
      setResponse("Diagnostic beep triggered. If you heard this, your audio engine is working.");
    } catch (err) {
      console.error("Beep failed:", err);
      setResponse("Audio Engine Error: Could not initialize local sound.");
    }
  };

  const playAlertSound = () => {
    try {
      initAudioContext();
      if (!audioContextRef.current) return;
      
      const oscillator = audioContextRef.current.createOscillator();
      const gainNode = audioContextRef.current.createGain();
      
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(880, audioContextRef.current.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(440, audioContextRef.current.currentTime + 0.5);
      
      gainNode.gain.setValueAtTime(0.15, audioContextRef.current.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioContextRef.current.currentTime + 0.8);
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContextRef.current.destination);
      
      oscillator.start();
      oscillator.stop(audioContextRef.current.currentTime + 0.8);
    } catch (err) {
      console.error("Alert sound failed:", err);
    }
  };

  // Handle automatic deadlock alerts
  useEffect(() => {
    if (activeAlert !== 'NONE') {
      // 1. Play Alert Sound
      playAlertSound();
      
      // 2. Generate Image (only if active or user is looking)
      if (isActive) {
        generateLiveFeed(activeAlert);
      }
      
      // 3. Announce in selected language
      const alertMessages: { [key: string]: { [lang: string]: string } } = {
        'DEADLOCK': {
          'en-US': 'Emergency! Deadlock detected in sector 4. Initiating rerouting.',
          'es-ES': '¡Emergencia! Punto muerto detectado en el sector 4. Iniciando redireccionamiento.',
          'fr-FR': 'Urgence ! Blocage détecté dans le secteur 4. Initialisation du déroutement.',
          'de-DE': 'Notfall! Deadlock in Sektor 4 erkannt. Umleitung wird eingeleitet.',
          'it-IT': 'Emergenza! Blocco rilevato nel settore 4. Inizio reindirizzamento.',
          'pt-BR': 'Emergência! Impasse detectado no setor 4. Iniciando o redirecionamento.',
          'ja-JP': '緊急事態！セクター4でデッドロックが検出されました。再ルーティングを開始します。',
          'ko-KR': '비상! 섹터 4에서 데드락이 감지되었습니다. 경로 재설정을 시작합니다.',
          'zh-CN': '紧急！在第 4 区检测到死锁。正在启动重新路由。',
          'ru-RU': 'Чрезвычайная ситуация! Обнаружена блокировка в секторе 4. Начало перенаправления.',
          'hi-IN': 'आपातकालीन! सेक्टर 4 में गतिरोध का पता चला। पुनर्रूटिंग शुरू की जा रही है।',
          'ta-IN': 'அவசரம்! பிரிவு 4 இல் முட்டுக்கட்டை கண்டறியப்பட்டது. மறுபயன்பாடு தொடங்கப்படுகிறது.',
          'ar-SA': 'طوارئ! تم اكتشاف طريق مسدود في القطاع 4. جاري بدء إعادة التوجيه.'
        },
        'INTRUSION': {
          'en-US': 'Security Alert! Unauthorized intrusion detected in restricted zone B.',
          'es-ES': '¡Alerta de seguridad! Intrusión no autorizada detectada en la zona restringida B.',
          'fr-FR': 'Alerte de sécurité ! Intrusion non autorisée détectée dans la zone restreinte B.',
          'de-DE': 'Sicherheitsalarm! Unbefugtes Eindringen in Sperrzone B erkannt.',
          'it-IT': 'Allarme sicurezza! Intrusione non autorizzata rilevata nella zona riservata B.',
          'pt-BR': 'Alerta de segurança! Intrusão não autorizada detectada na zona restrita B.',
          'ja-JP': 'セキュリティアラート！制限区域Bで不正侵入が検出されました。',
          'ko-KR': '보안 알림! 제한 구역 B에서 무단 침입이 감지되었습니다.',
          'zh-CN': '安全警报！在禁区 B 检测到非法入侵。',
          'ru-RU': 'Оповещение безопасности! Обнаружено несанкционированное проникновение в запретную зону B.',
          'hi-IN': 'सुरक्षा चेतावनी! प्रतिबंधित क्षेत्र B में अनधिकृत घुसपैठ का पता चला।',
          'ta-IN': 'பாதுகாப்பு எச்சரிக்கை! தடைசெய்யப்பட்ட மண்டலம் B இல் அங்கீகரிக்கப்படாத ஊடுருவல் கண்டறியப்பட்டது.',
          'ar-SA': 'تنبيه أمني! تم اكتشاف دخول غير مصرح به في المنطقة المحظورة ب.'
        },
        'THERMAL': {
          'en-US': 'Critical Warning! Thermal overload detected in robot unit 003. Emergency cooling engaged.',
          'es-ES': '¡Advertencia crítica! Sobrecarga térmica detectada en la unidad robótica 003. Enfriamiento de emergencia activado.',
          'fr-FR': 'Avertissement critique ! Surcharge thermique détectée dans l\'unité robotique 003. Refroidissement d\'urgence engagé.',
          'de-DE': 'Kritische Warnung! Thermische Überlastung in Robotereinheit 003 erkannt. Notkühlung aktiviert.',
          'it-IT': 'Avviso critico! Sovraccarico termico rilevato nell\'unità robot 003. Raffreddamento di emergenza attivato.',
          'pt-BR': 'Aviso crítico! Sobrecarga térmica detectada na unidade robótica 003. Resfriamento de emergência ativado.',
          'ja-JP': '重大な警告！ロボットユニット003で熱過負荷が検出されました。緊急冷却が開始されました。',
          'ko-KR': '심각한 경고! 로봇 유닛 003에서 열 과부하가 감지되었습니다. 비상 냉각이 시작되었습니다.',
          'zh-CN': '严重警告！在机器人单元 003 中检测到热过载。紧急冷却已启动。',
          'ru-RU': 'Критическое предупреждение! Обнаружен тепловой перегруз в роботе 003. Включено аварийное охлаждение.',
          'hi-IN': 'गंभीर चेतावनी! रोबोट यूनिट 003 में थर्मल ओवरलोड का पता चला। आपातकालीन कूलिंग शुरू।',
          'ta-IN': 'முக்கியமான எச்சரிக்கை! ரோபோ யூனிட் 003 இல் வெப்ப சுமை கண்டறியப்பட்டது. அவசர குளிர்ச்சி தொடங்கியது.',
          'ar-SA': 'تحذير حرج! تم اكتشاف حمل حراري زائد في وحدة الروبوت 003. تم تفعيل التبريد الطارئ.'
        },
        'SPILL': {
          'en-US': 'Hazard Alert! Chemical spill detected in aisle 7. Evacuating non-essential personnel.',
          'es-ES': '¡Alerta de peligro! Derrame químico detectado en el pasillo 7. Evacuando personal no esencial.',
          'fr-FR': 'Alerte de danger ! Déversement de produits chimiques détecté dans l\'allée 7. Évacuation du personnel non essentiel.',
          'de-DE': 'Gefahrenalarm! Chemikalienleck in Gang 7 erkannt. Evakuierung von nicht benötigtem Personal.',
          'it-IT': 'Allarme pericolo! Fuoriuscita di sostanze chimiche rilevata nella corsia 7. Evacuazione del personale non essenziale.',
          'pt-BR': 'Alerta de perigo! Vazamento químico detectado no corredor 7. Evacuando pessoal não essencial.',
          'ja-JP': 'ハザードアラート！通路7で化学物質の流出が検出されました。非必須要員を避難させています。',
          'ko-KR': '위험 알림! 7번 통로에서 화학 물질 유출이 감지되었습니다. 비필수 인원을 대피시킵니다.',
          'zh-CN': '危险警报！在 7 号走道检测到化学品泄漏。正在疏散非必要人员。',
          'ru-RU': 'Оповещение об опасности! Обнаружен разлив химикатов в проходе 7. Эвакуация второстепенного персонала.',
          'hi-IN': 'खतरा चेतावनी! गलियारे 7 में रासायनिक रिसाव का पता चला। गैर-जरूरी कर्मियों को बाहर निकाला जा रहा है।',
          'ta-IN': 'அபாய எச்சரிக்கை! சந்து 7 இல் இரசாயன கசிவு கண்டறியப்பட்டது. அத்தியாவசியமற்ற பணியாளர்கள் வெளியேற்றப்படுகிறார்கள்.',
          'ar-SA': 'تنبيه خطر! تم اكتشاف تسرب كيميائي في الممر 7. جاري إخلاء الموظفين غير الأساسيين.'
        }
      };
      
      const typeMessages = alertMessages[activeAlert] || alertMessages['DEADLOCK'];
      const msg = typeMessages[language] || typeMessages['en-US'] || 'Emergency detected. Initiating protocols.';
      
      setResponse(msg);
      speak(msg);
    }
  }, [activeAlert, isActive, language]);

  const toggleListening = () => {
    if (isListening) {
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      setTranscript("Speech recognition not supported in this browser. Please use Chrome.");
      return;
    }

    initAudioContext(); // Ensure audio context is ready

    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setTranscript("Listening...");
    };

    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      if (finalTranscript) {
        setTranscript(finalTranscript);
        handleAIResponse(finalTranscript);
        recognition.stop();
      } else if (interimTranscript) {
        setTranscript(interimTranscript);
      }
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error:", event.error);
      if (event.error === 'not-allowed') {
        setTranscript("Microphone Access Denied. Please enable microphone permissions in your browser.");
        setResponse("Permission Error: Microphone access is required for voice control. Check browser settings.");
      } else if (event.error === 'no-speech') {
        setTranscript("No speech detected.");
      } else {
        setTranscript(`Voice Error: ${event.error}`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch (err) {
      console.error("Recognition start failed:", err);
      setIsListening(false);
    }
  };

  const toggleActive = () => {
    const newActive = !isActive;
    setIsActive(newActive);
    if (newActive) {
      setResponse("Establishing secure neural link...");
      speak("Neural link established. SwarmGuard mediator is now online. I am monitoring all logistics sectors and standing by for your commands.");
    } else {
      setResponse("");
      setImageUrl(null);
      setImageExplanation('');
      setBrailleExplanation('');
    }
  };

  return (
    <div className="flex flex-col gap-4 p-6 bg-indigo-600/10 rounded-2xl border border-indigo-500/30 backdrop-blur-xl relative overflow-hidden group">
      {/* Animated Background Pulse */}
      {isActive && (
        <div className="absolute inset-0 bg-indigo-500/5 animate-pulse pointer-events-none" />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-lg transition-colors",
            isActive ? "bg-indigo-500 text-white" : "bg-white/5 text-white/40"
          )}>
            <Radio className={cn("w-5 h-5", isActive && "animate-pulse")} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Gemini Live Agent</h2>
            <p className="text-[10px] text-indigo-400 uppercase tracking-widest font-bold">Multimodal Swarm Whisperer</p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          {/* Language Selector */}
          <div className="flex flex-wrap gap-1 bg-white/5 rounded-lg p-0.5 border border-white/10 max-w-[200px] sm:max-w-none">
            <button
              onClick={playDiagnosticBeep}
              className="px-2 py-1 rounded text-[9px] font-bold transition-all border bg-white/5 border-white/10 text-white/40 hover:text-white/70 flex items-center gap-1"
              title="Test System Audio"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              TEST
            </button>
            <button
              onClick={() => setIsHighPerformance(!isHighPerformance)}
              className={cn(
                "px-2 py-1 rounded text-[9px] font-bold transition-all border flex items-center gap-1",
                isHighPerformance 
                  ? "bg-red-500 border-red-400 text-white shadow-lg" 
                  : "bg-white/5 border-white/10 text-white/40 hover:text-white/70"
              )}
              title="High Performance Mode: Minimizes latency for sub-second responses"
            >
              <Zap className="w-2.5 h-2.5" />
              ULTRA
            </button>
            {languages.map((lang) => (
              <button
                key={lang.code}
                onClick={() => {
                  setLanguage(lang.code);
                }}
                className={cn(
                  "px-2 py-1 rounded text-[9px] font-bold transition-all",
                  language === lang.code
                    ? "bg-indigo-500 text-white shadow-lg" 
                    : "text-white/40 hover:text-white/70"
                )}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setIsVisionEnabled(!isVisionEnabled)}
            className={cn(
              "px-4 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all border flex items-center gap-2",
              isVisionEnabled 
                ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-400" 
                : "bg-white/5 border-white/10 text-white/40 hover:bg-white/10"
            )}
          >
            {isVisionEnabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            {isVisionEnabled ? "Vision On" : "Vision Off"}
          </button>

          <button
            onClick={connectLive}
            disabled={isLiveConnecting}
            className={cn(
              "flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all duration-300 shadow-xl flex items-center gap-2",
              isLiveMode 
                ? "bg-red-500 text-white hover:bg-red-600 shadow-red-500/20" 
                : "bg-indigo-600 text-white shadow-indigo-500/30 hover:bg-indigo-500 hover:scale-[1.02] active:scale-[0.98] animate-pulse hover:animate-none"
            )}
            id="initiate-live-link-button"
          >
            {isLiveConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : isLiveMode ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {isLiveConnecting ? "Connecting..." : isLiveMode ? "Terminate Live" : "Initiate Live Link"}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {(isActive || isLiveMode) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="space-y-4 overflow-hidden"
          >
            {isLiveMode && (
              <div className="p-4 bg-indigo-500/20 border border-indigo-400/30 rounded-xl flex items-center justify-between animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 bg-red-500 rounded-full animate-ping" />
                  <span className="text-xs font-bold uppercase tracking-widest">Live Voice Session Active</span>
                </div>
                <span className="text-[10px] text-indigo-300 font-mono">16kHz PCM // Low Latency</span>
              </div>
            )}
            {/* Translation Mode Toggle */}
            <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/10 mt-4">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "p-1.5 rounded-md",
                  isTranslationMode ? "bg-emerald-500/20 text-emerald-400" : "bg-white/5 text-white/40"
                )}>
                  <RefreshCw className={cn("w-4 h-4", isTranslationMode && "animate-spin-slow")} />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Translation Mode</p>
                  <p className="text-[9px] text-emerald-400 uppercase tracking-wider font-bold">
                    {isTranslationMode ? "Translating Voice Input" : "Voice-to-Voice Translator"}
                  </p>
                </div>
              </div>
              
              <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-3">
                  {isTranslationMode && (
                  <div className="flex bg-black/40 rounded-lg p-0.5 border border-white/10">
                    {languages.map((lang) => (
                      <button
                        key={`target-${lang.code}`}
                        onClick={() => setTargetLanguage(lang.code)}
                        className={cn(
                          "px-2 py-1 rounded text-[9px] font-bold transition-all",
                          targetLanguage === lang.code 
                            ? "bg-emerald-500 text-white shadow-lg" 
                            : "text-white/40 hover:text-white/70"
                        )}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                )}
                
                <button
                  onClick={() => setIsTranslationMode(!isTranslationMode)}
                  className={cn(
                    "w-10 h-5 rounded-full relative transition-colors duration-300",
                    isTranslationMode ? "bg-emerald-500" : "bg-white/10"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 w-3 h-3 bg-white rounded-full transition-all duration-300",
                    isTranslationMode ? "left-6" : "left-1"
                  )} />
                </button>
              </div>
            </div>
          </div>
            
            {isTranslationMode && (
              <motion.p 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                className="text-[10px] text-emerald-400/70 italic px-1"
              >
                * AI will translate your words into the target language instead of answering questions.
              </motion.p>
            )}

            {/* Simulated Video/Image Feed */}
            <div className="aspect-video bg-black rounded-xl border border-white/10 relative overflow-hidden">
              {(isGeneratingNeural || isResolvingVisually) ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm z-20">
                  <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mb-4" />
                  <p className="text-[10px] text-indigo-300 uppercase tracking-[0.2em] font-bold animate-pulse">
                    {loadingMessage}
                  </p>
                </div>
              ) : imageUrl ? (
                <img 
                  src={imageUrl} 
                  alt="Neural Snapshot"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <>
                  <div className="absolute inset-0 bg-[url('https://picsum.photos/seed/warehouse/800/450')] bg-cover bg-center opacity-40 grayscale" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />
                </>
              )}
              
              {/* HUD Elements */}
              <div className="absolute top-3 left-3 flex items-center gap-2 z-10">
                <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span className="text-[9px] font-mono text-white/70 uppercase tracking-tighter">
                  {imageUrl ? "Neural Snapshot // Active" : "Simulated Feed // Robot_004"}
                </span>
              </div>
              
              {!imageUrl && !isGeneratingNeural && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                  <button 
                    onClick={generateLiveFeed}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-widest shadow-2xl shadow-indigo-500/40 border border-indigo-400/30 transition-all hover:scale-105 active:scale-95"
                  >
                    Generate Robot Vision
                  </button>
                  <p className="text-[9px] text-white/40 uppercase tracking-tighter">Powered by Gemini 2.5 Flash Image</p>
                </div>
              )}
              
              <div className="absolute bottom-3 left-3 right-3 z-10">
                <div className="flex justify-between items-end">
                  <div className="space-y-1">
                    <div className="text-[8px] text-white/40 uppercase">Object Detection</div>
                    <div className="flex gap-1">
                      <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-400 text-[8px] rounded border border-emerald-500/30">PATH_CLEAR</span>
                      <span className="px-1.5 py-0.5 bg-indigo-500/20 text-indigo-400 text-[8px] rounded border border-indigo-500/30">SHELF_ID_A12</span>
                    </div>
                  </div>
                  <Zap className="w-4 h-4 text-indigo-400 animate-bounce" />
                </div>
              </div>

              {/* Scanline Effect */}
              <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%] z-10" />
            </div>

            {/* Image Explanation & Braille */}
            {imageUrl && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-3"
              >
                <div className="p-3 bg-white/5 rounded-xl border border-white/10">
                  <div className="flex justify-between items-start mb-1">
                    <div className="text-[9px] uppercase tracking-widest text-indigo-400 font-bold">Visual Analysis</div>
                    <button 
                      onClick={() => speak(imageExplanation)}
                      className="p-1 hover:bg-white/10 rounded transition-colors"
                      title="Speak Analysis"
                    >
                      <Radio className={cn("w-3 h-3 text-indigo-400", isSpeaking && "animate-pulse")} />
                    </button>
                  </div>
                  <p className="text-[11px] text-white/80 leading-relaxed italic">
                    "{imageExplanation}"
                  </p>
                </div>

                <div className="p-3 bg-indigo-500/5 rounded-xl border border-indigo-500/10">
                  <div className="text-[9px] uppercase tracking-widest text-indigo-400 font-bold mb-1">Accessibility (Braille)</div>
                  <p className="text-lg text-indigo-300 tracking-widest break-all font-mono">
                    {brailleExplanation}
                  </p>
                </div>
              </motion.div>
            )}

            {/* API Key Warning */}
            {!hasApiKey && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Key className="w-3 h-3 text-amber-500" />
                  <p className="text-[9px] text-amber-200/70">Paid API Key required for Neural Feed</p>
                </div>
                <button 
                  onClick={handleOpenKeySelector}
                  className="text-[9px] font-bold text-amber-500 hover:underline"
                >
                  Select Key
                </button>
              </div>
            )}

            {/* Voice Waveform Simulation */}
            <div className="flex items-center justify-center gap-1 h-12">
              {[...Array(20)].map((_, i) => (
                <motion.div
                  key={i}
                  animate={{
                    height: isListening || response || isSpeaking ? [10, Math.random() * 40 + 10, 10] : 4
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: 0.5,
                    delay: i * 0.05
                  }}
                  className={cn(
                    "w-1 rounded-full transition-colors",
                    isListening ? "bg-indigo-400" : (response || isSpeaking) ? "bg-emerald-400" : "bg-white/10"
                  )}
                />
              ))}
            </div>

            {/* Transcript & Response */}
            <div className="space-y-3">
              <div className="px-3 py-2 bg-white/5 rounded-lg border border-white/10">
                <p className="text-[8px] text-white/30 uppercase font-bold mb-1">Try saying:</p>
                <div className="flex flex-wrap gap-2">
                  <span className="text-[9px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">"What's the swarm status?"</span>
                  <span className="text-[9px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">"Help me clear a deadlock"</span>
                  <span className="text-[9px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">"Explain the security protocols"</span>
                  <span className="text-[9px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">"What do you see in the neural feed?"</span>
                </div>
              </div>

              <div className="p-3 bg-black/40 rounded-xl border border-white/5 min-h-[60px]">
                <div className="text-[9px] uppercase tracking-widest text-white/30 mb-1">User Voice Input</div>
                <p className="text-xs text-white/80 italic">
                  {transcript || "Waiting for voice command..."}
                </p>
              </div>

              <div className="p-3 bg-indigo-500/10 rounded-xl border border-indigo-500/20 min-h-[60px]">
                <div className="flex justify-between items-center mb-1">
                  <div className="text-[9px] uppercase tracking-widest text-indigo-400 font-bold">Gemini Live Response</div>
                  <div className="flex gap-2">
                    <button 
                      onClick={playDiagnosticBeep}
                      className="text-[8px] text-white/40 hover:text-white/60 uppercase tracking-tighter"
                      title="Test Audio Engine"
                    >
                      Test Audio
                    </button>
                    <button 
                      onClick={() => {
                        initAudioContext();
                        setResponse("Audio engine resumed. Try playing the response again.");
                      }}
                      className="text-[8px] text-amber-500/60 hover:text-amber-500 uppercase tracking-tighter"
                      title="Force Audio Resume"
                    >
                      Resume Audio
                    </button>
                    {response && (
                      <button 
                        onClick={() => speak(response)}
                        className="p-1 hover:bg-white/10 rounded transition-colors"
                        title="Repeat Response"
                      >
                        <Radio className={cn("w-3 h-3 text-indigo-400", isSpeaking && "animate-pulse")} />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-indigo-100 leading-relaxed">
                  {response || "I am standing by. How can I assist with the swarm today?"}
                </p>
                {audioError && (
                  <div className="mt-2 text-[8px] text-red-400 font-bold uppercase tracking-widest flex items-center gap-1">
                    <ShieldAlert className="w-2 h-2" />
                    {audioError}
                  </div>
                )}
              </div>
            </div>

            {/* Controls */}
            <div className="flex gap-2">
              <button
                onClick={toggleListening}
                className={cn(
                  "flex-1 py-3 rounded-xl flex items-center justify-center gap-2 transition-all font-bold text-xs relative overflow-hidden",
                  isListening 
                    ? "bg-red-500 text-white animate-pulse" 
                    : "bg-white/10 hover:bg-white/20 text-white"
                )}
              >
                {isListening && (
                  <motion.div 
                    initial={{ scale: 0 }}
                    animate={{ scale: [1, 1.5, 1] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="absolute inset-0 bg-white/20"
                  />
                )}
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isListening ? "Listening..." : "Voice Control"}
              </button>
              
              <button 
                onClick={generateNeuralStream}
                disabled={isGeneratingStream}
                className={cn(
                  "px-4 py-3 bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 rounded-xl transition-all flex items-center gap-2 border border-indigo-500/30",
                  isGeneratingStream && "animate-pulse opacity-50"
                )}
                title="Generate Neural Stream"
              >
                {isGeneratingStream ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                <span className="text-[10px] font-bold uppercase tracking-widest">Neural Stream</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!isActive && (
        <div className="mt-4 flex items-center gap-3 p-3 bg-indigo-500/5 rounded-xl border border-indigo-500/10">
          <ShieldAlert className="w-4 h-4 text-indigo-400" />
          <p className="text-[10px] text-indigo-200/60 leading-tight">
            Connect to the <span className="text-indigo-400 font-bold">Live Agent</span> to enable real-time voice mediation and telepresence control.
          </p>
        </div>
      )}
    </div>
  );
};
