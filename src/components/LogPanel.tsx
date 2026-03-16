import React from 'react';
import { TelemetryLog } from '../types';
import { Terminal, Clock } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface LogPanelProps {
  logs: TelemetryLog[];
}

export const LogPanel: React.FC<LogPanelProps> = ({ logs }) => {
  return (
    <div className="flex flex-col h-full bg-black/40 rounded-2xl border border-white/10 backdrop-blur-xl overflow-hidden">
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-white/5">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">System Telemetry</h3>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-500/10 rounded-full border border-emerald-500/20">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[10px] text-emerald-400 font-medium uppercase tracking-wider">Live</span>
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono">
        {logs.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-white/20">
            <Clock className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-xs">Waiting for telemetry data...</p>
          </div>
        )}
        {logs.map((log, i) => (
          <div 
            key={i} 
            className={cn(
              "text-[11px] leading-relaxed animate-in fade-in slide-in-from-left-2",
              log.type === 'error' ? "text-red-400" : 
              log.type === 'warning' ? "text-amber-400" : 
              log.type === 'success' ? "text-emerald-400" : 
              "text-white/60"
            )}
          >
            <span className="opacity-30 mr-2">[{log.timestamp}]</span>
            <span className="font-bold mr-2">ROBOT_{log.robotId}:</span>
            <span>{log.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
