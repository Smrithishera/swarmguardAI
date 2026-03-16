import React, { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, Brain, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { GoogleGenAI } from "@google/genai";
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface AIResolutionPanelProps {
  onResolve: (resolution: string) => void;
  isDeadlocked: boolean;
  activeAlert: string;
}

export const AIResolutionPanel: React.FC<AIResolutionPanelProps> = ({ onResolve, isDeadlocked, activeAlert }) => {
  const [image, setImage] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const onDrop = (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [] },
    multiple: false
  } as any);

  const handleAnalyze = async () => {
    if (!image) return;
    setAnalyzing(true);
    setResult(null);
    
    // Simulate GCS upload
    console.log("Uploading robot camera feed to Google Cloud Storage bucket: swarm-telemetry-001");

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });
      const model = "gemini-3-flash-preview";
      
      const base64Data = image.split(',')[1];
      
      const prompt = `
        You are the SwarmGuard AI Mediator. 
        Analyze this robot camera feed from a warehouse.
        The current system alert is: ${activeAlert}.
        
        Identify the specific issue in the image (e.g., a fallen crate, a spill, a deadlock, or a person).
        Provide a specific resolution protocol to resolve this ${activeAlert} event.
        
        Format your response as:
        EVENT_TYPE: ${activeAlert}
        VISUAL_OBSERVATION: [What you see in the image]
        SEVERITY: [Low/Medium/High]
        RESOLUTION_PROTOCOL: [Specific instruction to resolve the issue]
      `;

      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: base64Data
                }
              }
            ]
          }
        ]
      });

      const text = response.text || "Unable to analyze image.";
      setResult(text);
      onResolve(text);
    } catch (error: any) {
      console.error("AI Analysis failed:", error);
      if (error.message?.includes('429') || error.message?.includes('quota')) {
        const fallbackText = `EVENT_TYPE: ${activeAlert}\nVISUAL_OBSERVATION: Neural analysis at capacity. Using emergency heuristic override.\nSEVERITY: Medium\nRESOLUTION_PROTOCOL: Emergency override initiated. All units back up 1m and resume nominal pathing.`;
        setResult(fallbackText);
        onResolve(fallbackText);
      } else {
        setResult("Error: AI Mediation service unavailable. Check API configuration.");
      }
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 bg-white/5 rounded-2xl border border-white/10 backdrop-blur-xl h-full">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-500/20 rounded-lg">
          <Brain className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white">AI Mediator</h2>
          <p className="text-xs text-white/50">Multimodal Deadlock Resolution</p>
        </div>
      </div>

      {!isDeadlocked ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-white/5 rounded-xl">
          <CheckCircle2 className="w-12 h-12 text-emerald-500/50 mb-4" />
          <p className="text-white/40 text-sm">System status nominal. No active deadlocks detected.</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-4">
          <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200/80 leading-relaxed">
              <span className="font-bold text-amber-500 uppercase">{activeAlert} DETECTED:</span> System requires visual verification. Upload camera feed for AI mediation and recovery protocol.
            </div>
          </div>

          <div
            {...getRootProps()}
            className={cn(
              "flex-1 border-2 border-dashed rounded-xl transition-all duration-200 flex flex-col items-center justify-center p-6 cursor-pointer",
              isDragActive ? "border-indigo-500 bg-indigo-500/10" : "border-white/10 hover:border-white/20 hover:bg-white/5",
              image ? "border-emerald-500/50" : ""
            )}
          >
            <input {...getInputProps()} />
            {image ? (
              <div className="relative w-full h-full min-h-[150px]">
                <img src={image} alt="Robot feed" className="w-full h-full object-cover rounded-lg" />
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-lg">
                  <p className="text-white text-xs font-medium">Click to replace image</p>
                </div>
              </div>
            ) : (
              <>
                <Upload className="w-8 h-8 text-white/20 mb-3" />
                <p className="text-white/60 text-sm font-medium">Drop robot camera feed here</p>
                <p className="text-white/30 text-[10px] mt-1">Supports JPG, PNG (Max 5MB)</p>
              </>
            )}
          </div>

          <button
            onClick={handleAnalyze}
            disabled={!image || analyzing}
            className={cn(
              "w-full py-3 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2",
              !image || analyzing 
                ? "bg-white/5 text-white/20 cursor-not-allowed" 
                : "bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-500/20 active:scale-[0.98]"
            )}
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Mediating Swarm...
              </>
            ) : (
              <>
                <Brain className="w-4 h-4" />
                Run AI Mediation
              </>
            )}
          </button>

          {result && (
            <div className="mt-2 p-4 bg-indigo-950/30 border border-indigo-500/20 rounded-xl animate-in fade-in slide-in-from-bottom-2">
              <div className="text-[10px] uppercase tracking-widest text-indigo-400 font-bold mb-2">AI Resolution Output</div>
              <pre className="text-xs text-indigo-100/90 whitespace-pre-wrap font-mono leading-relaxed">
                {result}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
