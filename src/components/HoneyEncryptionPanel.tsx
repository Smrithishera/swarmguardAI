import React, { useState } from 'react';
import { Shield, Lock, Unlock, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const HoneyEncryptionPanel: React.FC = () => {
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [decryptedData, setDecryptedData] = useState<{
    coords: string;
    status: string;
    isHoney: boolean;
  } | null>(null);

  const handleDecrypt = () => {
    if (key === 'SWARM_ALPHA_2026') {
      setDecryptedData({
        coords: "40.7128° N, 74.0060° W (Warehouse Sector A-12)",
        status: "SECURE - ACTIVE SWARM",
        isHoney: false
      });
    } else {
      // Honey Data (Decoy)
      setDecryptedData({
        coords: "34.0522° N, 118.2437° W (Decoy Sector Z-99)",
        status: "UNAUTHORIZED ACCESS DETECTED - ROUTING TO DECOY",
        isHoney: true
      });
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 bg-[#0f172a]/80 rounded-2xl border border-indigo-500/20 backdrop-blur-xl h-full relative overflow-hidden">
      {/* Background Glow */}
      <div className="absolute -top-24 -right-24 w-48 h-48 bg-indigo-500/10 blur-[100px] rounded-full" />
      
      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-500/20 rounded-lg">
          <Shield className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white">Cyber-Defense</h2>
          <p className="text-xs text-white/50">Honey Encryption Layer</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="p-4 bg-indigo-950/40 border border-indigo-500/20 rounded-xl">
          <p className="text-xs text-indigo-200/70 leading-relaxed">
            Unauthorized decryption attempts trigger <span className="text-indigo-400 font-bold">Honey Data</span>. 
            Attackers are routed to decoy coordinates while the real swarm remains hidden.
          </p>
        </div>

        <div className="space-y-2">
          <label className="text-[10px] uppercase tracking-widest text-white/40 font-bold ml-1">Access Key</label>
          <div className="relative">
            <input
              type={showKey ? "text" : "password"}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Enter decryption key..."
              className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-indigo-500/50 transition-colors"
            />
            <button 
              onClick={() => setShowKey(!showKey)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/20 hover:text-white/50 transition-colors"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          onClick={handleDecrypt}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 active:scale-[0.98]"
        >
          <Unlock className="w-4 h-4" />
          Decrypt Swarm Coordinates
        </button>

        {decryptedData && (
          <div className={cn(
            "p-4 rounded-xl border animate-in zoom-in-95 duration-300",
            decryptedData.isHoney 
              ? "bg-red-500/10 border-red-500/20" 
              : "bg-emerald-500/10 border-emerald-500/20"
          )}>
            <div className="flex items-center gap-2 mb-3">
              {decryptedData.isHoney ? (
                <AlertCircle className="w-4 h-4 text-red-500" />
              ) : (
                <Lock className="w-4 h-4 text-emerald-500" />
              )}
              <span className={cn(
                "text-[10px] uppercase tracking-widest font-bold",
                decryptedData.isHoney ? "text-red-500" : "text-emerald-500"
              )}>
                {decryptedData.isHoney ? "Honey Decoy Active" : "Authentication Success"}
              </span>
            </div>
            
            <div className="space-y-2">
              <div>
                <div className="text-[9px] text-white/30 uppercase mb-0.5">Coordinates</div>
                <div className="text-xs font-mono text-white/90">{decryptedData.coords}</div>
              </div>
              <div>
                <div className="text-[9px] text-white/30 uppercase mb-0.5">System Status</div>
                <div className="text-xs font-mono text-white/90">{decryptedData.status}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
