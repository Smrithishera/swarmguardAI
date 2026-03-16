import React, { Component, useState, useEffect, useCallback } from 'react';
import { SwarmSimulation } from './components/SwarmSimulation';
import { LogPanel } from './components/LogPanel';
import { AIResolutionPanel } from './components/AIResolutionPanel';
import { HoneyEncryptionPanel } from './components/HoneyEncryptionPanel';
import { LiveAgentPanel } from './components/LiveAgentPanel';
import { Robot, TelemetryLog, AlertType } from './types';
import { Box, Shield, Activity, RefreshCw, AlertCircle, Info, Radio, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { auth, db, signIn, signOut } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  doc, 
  setDoc,
  getDocFromServer
} from 'firebase/firestore';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

class ErrorBoundary extends Component<any, any> {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black flex items-center justify-center p-8 font-mono">
          <div className="max-w-md w-full border border-rose-500/30 bg-rose-500/5 p-6 rounded-lg">
            <h2 className="text-rose-500 text-xl mb-4 flex items-center gap-2">
              <AlertCircle className="w-6 h-6" />
              SYSTEM_CRITICAL_ERROR
            </h2>
            <pre className="text-rose-400/70 text-xs overflow-auto max-h-40 mb-6 p-4 bg-black/40 rounded">
              {this.state.error?.message || 'Unknown Error'}
            </pre>
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-2 bg-rose-500 text-black font-bold hover:bg-rose-400 transition-colors"
            >
              REBOOT_SYSTEM
            </button>
          </div>
        </div>
      );
    }
    return (this as any).props.children;
  }
}

const INITIAL_ROBOTS: Robot[] = [
  { id: '001', position: { x: 100, y: 100 }, target: { x: 700, y: 500 }, status: 'moving', color: '#10b981', path: [] },
  { id: '002', position: { x: 700, y: 100 }, target: { x: 100, y: 500 }, status: 'moving', color: '#3b82f6', path: [] },
  { id: '003', position: { x: 400, y: 50 }, target: { x: 400, y: 550 }, status: 'moving', color: '#8b5cf6', path: [] },
  { id: '004', position: { x: 50, y: 300 }, target: { x: 750, y: 300 }, status: 'moving', color: '#f59e0b', path: [] },
  { id: '005', position: { x: 100, y: 500 }, target: { x: 700, y: 100 }, status: 'moving', color: '#ec4899', path: [] },
];

export default function App() {
  const [robots, setRobots] = useState<Robot[]>(INITIAL_ROBOTS);
  const [logs, setLogs] = useState<TelemetryLog[]>([]);
  const [isDeadlocked, setIsDeadlocked] = useState(false);
  const [activeAlert, setActiveAlert] = useState<AlertType>('NONE');
  const [simulationActive, setSimulationActive] = useState(true);
  const [rounds, setRounds] = useState(0);
  const [isInitializing, setIsInitializing] = useState(true);
  const [initProgress, setInitProgress] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Test Firestore Connection
  useEffect(() => {
    if (isAuthReady && user) {
      const testConnection = async () => {
        try {
          await getDocFromServer(doc(db, 'system', 'state'));
        } catch (error) {
          if (error instanceof Error && error.message.includes('the client is offline')) {
            console.error("Firebase connection error: The client is offline.");
          }
        }
      };
      testConnection();
    }
  }, [isAuthReady, user]);

  // Sync Logs from Firestore
  useEffect(() => {
    if (!isAuthReady || !user) return;

    const q = query(collection(db, 'logs'), orderBy('timestamp', 'desc'), limit(50));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newLogs = snapshot.docs.map(doc => doc.data() as TelemetryLog);
      setLogs(newLogs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'logs');
    });

    return () => unsubscribe();
  }, [isAuthReady, user]);

  // Sync System State from Firestore
  useEffect(() => {
    if (!isAuthReady || !user) return;

    const unsubscribe = onSnapshot(doc(db, 'system', 'state'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setActiveAlert(data.activeAlert || 'NONE');
        setIsDeadlocked(data.isDeadlocked || false);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'system/state');
    });

    return () => unsubscribe();
  }, [isAuthReady, user]);

  useEffect(() => {
    if (isInitializing) {
      const interval = setInterval(() => {
        setInitProgress(prev => {
          if (prev >= 100) {
            clearInterval(interval);
            setTimeout(() => setIsInitializing(false), 800);
            return 100;
          }
          return prev + 2;
        });
      }, 30);
      return () => clearInterval(interval);
    }
  }, [isInitializing]);

  const addLog = useCallback(async (message: string, robotId: string, type: TelemetryLog['type'] = 'info') => {
    const newLog: TelemetryLog = {
      timestamp: new Date().toISOString(),
      robotId,
      message,
      type,
    };
    
    // Optimistic local update
    setLogs((prev) => [newLog, ...prev].slice(0, 50));

    // Persist to Firestore if authenticated
    if (user) {
      try {
        await addDoc(collection(db, 'logs'), newLog);
      } catch (error) {
        console.error("Failed to persist log:", error);
      }
    }
  }, [user]);

  // Simulation Loop
  useEffect(() => {
    if (!simulationActive || activeAlert !== 'NONE') return;

    const interval = setInterval(() => {
      // Random Emergency Trigger (very low chance per tick)
      if (Math.random() < 0.003) {
        const emergencies: AlertType[] = ['INTRUSION', 'THERMAL', 'SPILL', 'OBSTACLE', 'BATTERY_LOW', 'NETWORK_OFFLINE'];
        const selected = emergencies[Math.floor(Math.random() * emergencies.length)];
        setActiveAlert(selected);
        addLog(`CRITICAL: ${selected} detected in Sector ${Math.floor(Math.random() * 9) + 1}`, 'SYSTEM', 'error');
        return;
      }

      setRobots((prev) => {
        const next = prev.map((robot) => {
          if (robot.status !== 'moving') return robot;

          // 1. Target Force
          const dx = robot.target.x - robot.position.x;
          const dy = robot.target.y - robot.position.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < 10) {
            // Reached target, pick new one
            setRounds(r => r + 1);
            const newTarget = {
              x: Math.random() * 700 + 50,
              y: Math.random() * 500 + 50,
            };
            return { ...robot, target: newTarget };
          }

          // Normalize target vector
          let tx = dx / dist;
          let ty = dy / dist;

          // 2. Separation Force (Avoid other robots)
          let sx = 0;
          let sy = 0;
          const separationRadius = 60;

          prev.forEach(other => {
            if (other.id === robot.id) return;
            const sdx = robot.position.x - other.position.x;
            const sdy = robot.position.y - other.position.y;
            const sdist = Math.sqrt(sdx * sdx + sdy * sdy);

            if (sdist < separationRadius && sdist > 0) {
              // Push away inversely proportional to distance
              sx += (sdx / sdist) * (separationRadius / sdist);
              sy += (sdy / sdist) * (separationRadius / sdist);
            }
          });

          // Combine forces (Target is stronger than separation usually)
          const speed = 1.8;
          let vx = tx + sx * 0.5;
          let vy = ty + sy * 0.5;

          // Re-normalize velocity
          const vlen = Math.sqrt(vx * vx + vy * vy);
          vx = (vx / vlen) * speed;
          vy = (vy / vlen) * speed;

          return {
            ...robot,
            position: {
              x: robot.position.x + vx,
              y: robot.position.y + vy,
            },
          };
        });

        // Forced Deadlock Trigger (System generated "issue")
        if (Math.random() < 0.001) {
          const r1 = next[0];
          const r2 = next[1];
          setIsDeadlocked(true);
          setActiveAlert('DEADLOCK');
          addLog(`Artificial Deadlock initiated for training.`, 'SYSTEM', 'warning');
          return next.map(r => {
            if (r.id === r1.id || r.id === r2.id) return { ...r, status: 'deadlock' };
            return r;
          });
        }

        return next;
      });
    }, 50);

    return () => clearInterval(interval);
  }, [simulationActive, isDeadlocked, addLog]);

  const handleAIResolution = (resolution: string) => {
    addLog(`AI Mediation received: ${resolution}`, 'SYSTEM', 'success');
    
    // Resolve issues based on current alert type
    setTimeout(() => {
      setRobots((prev) => {
        return prev.map(r => {
          let updated = { ...r, status: 'moving' as const };
          
          if (activeAlert === 'BATTERY_LOW' && (r.id === '002' || r.id === '001')) {
            // Send to charging station at corner
            updated.target = { x: 50, y: 50 };
            addLog(`ROBOT_${r.id} rerouted to Charging Station Alpha.`, 'SYSTEM', 'info');
          }
          
          if (activeAlert === 'OBSTACLE') {
            // Move away from the obstacle at 500, 300
            const dx = r.position.x - 500;
            const dy = r.position.y - 300;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 150) {
              updated.target = { 
                x: r.position.x + (dx / dist) * 200, 
                y: r.position.y + (dy / dist) * 200 
              };
            }
          }

          if (activeAlert === 'DEADLOCK' && r.status === 'deadlock') {
            // Back up slightly
            updated.position = {
              x: r.position.x - (r.target.x - r.position.x) * 0.1,
              y: r.position.y - (r.target.y - r.position.y) * 0.1,
            };
          }

          if (activeAlert === 'NETWORK_OFFLINE') {
            addLog(`Mesh network re-established. ROBOT_${r.id} re-synced.`, 'SYSTEM', 'info');
          }

          return updated;
        });
      });

      setIsDeadlocked(false);
      setActiveAlert('NONE');
      addLog(`Issue [${activeAlert}] resolved. System status: NOMINAL.`, "SYSTEM", "success");

      if (user) {
        try {
          setDoc(doc(db, 'system', 'state'), {
            activeAlert: 'NONE',
            isDeadlocked: false,
            lastUpdated: new Date().toISOString()
          }, { merge: true });
        } catch (error) {
          console.error("Failed to sync resolution to Firestore:", error);
        }
      }
    }, 2000);
  };

  const handleLiveCommand = (command: string) => {
    if (command === 'RESOLVE_DEADLOCK' || command === 'RESOLVE') {
      handleAIResolution("Voice command: Manual override to clear path.");
    }
  };

  const resetSimulation = async () => {
    setRobots(INITIAL_ROBOTS);
    setLogs([]);
    setIsDeadlocked(false);
    setActiveAlert('NONE');
    setSimulationActive(true);
    addLog("System reset. Initializing swarm...", "SYSTEM", "info");

    if (user) {
      try {
        await setDoc(doc(db, 'system', 'state'), {
          activeAlert: 'NONE',
          isDeadlocked: false,
          lastUpdated: new Date().toISOString()
        }, { merge: true });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'system/state');
      }
    }
  };

  if (isInitializing) {
    return (
      <div className="fixed inset-0 bg-[#050505] z-[200] flex flex-col items-center justify-center font-mono">
        {/* CRT Overlay for Loader */}
        <div className="absolute inset-0 pointer-events-none opacity-[0.05] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
        
        <div className="w-64 h-1 bg-white/10 rounded-full overflow-hidden mb-4 relative">
          <motion.div 
            className="h-full bg-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.5)]"
            initial={{ width: 0 }}
            animate={{ width: `${initProgress}%` }}
          />
        </div>
        <div className="text-indigo-400 text-[10px] tracking-[0.3em] uppercase animate-pulse">
          Initializing SwarmGuard OS v3.1... {initProgress}%
        </div>
        <div className="mt-12 grid grid-cols-2 gap-x-16 gap-y-3 text-[9px] text-white/20 uppercase tracking-widest">
          <div className="flex items-center gap-2">
            <div className={`w-1 h-1 rounded-full ${initProgress > 20 ? 'bg-emerald-500' : 'bg-white/10'}`} />
            Neural Link
          </div>
          <div className="flex items-center gap-2">
            <div className={`w-1 h-1 rounded-full ${initProgress > 40 ? 'bg-emerald-500' : 'bg-white/10'}`} />
            Mesh Network
          </div>
          <div className="flex items-center gap-2">
            <div className={`w-1 h-1 rounded-full ${initProgress > 60 ? 'bg-emerald-500' : 'bg-white/10'}`} />
            Encryption
          </div>
          <div className="flex items-center gap-2">
            <div className={`w-1 h-1 rounded-full ${initProgress > 80 ? 'bg-emerald-500' : 'bg-white/10'}`} />
            Auth Protocol
          </div>
        </div>
      </div>
    );
  }

  if (!user && isAuthReady) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center p-6 font-sans">
        <div className="absolute inset-0 z-0">
          <img 
            src="https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&q=80&w=2000" 
            alt="Warehouse" 
            className="w-full h-full object-cover opacity-20 grayscale"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050505] via-transparent to-[#050505]" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 max-w-md w-full bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-3xl shadow-2xl text-center"
        >
          <div className="w-16 h-16 bg-indigo-600/20 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-indigo-500/30">
            <ShieldCheck className="w-8 h-8 text-indigo-400" />
          </div>
          <h1 className="text-3xl font-bold mb-2 tracking-tight">SwarmGuard</h1>
          <p className="text-white/50 text-sm mb-8">Secure Autonomous Warehouse Management System. Please authenticate to access the control terminal.</p>
          
          <button 
            onClick={signIn}
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-3 group"
          >
            <LogIn className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            Authenticate with Google
          </button>
          
          <div className="mt-8 pt-8 border-t border-white/5 flex items-center justify-center gap-6 opacity-30 grayscale">
            <div className="text-[10px] uppercase tracking-widest font-bold">GCP_SECURE</div>
            <div className="text-[10px] uppercase tracking-widest font-bold">FIRESTORE_SYNC</div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-indigo-500/30 relative overflow-hidden">
      {/* Background Image with Overlay */}
      <div className="fixed inset-0 z-0">
        <img 
          src="https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&q=80&w=2000" 
          alt="Realistic Warehouse" 
          className="w-full h-full object-cover opacity-30 grayscale contrast-125"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505] via-[#050505]/90 to-[#050505]" />
        
        {/* Scanline Effect */}
        <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
      </div>

      <div className={cn(
        "relative z-10 flex flex-col h-screen",
        activeAlert !== 'NONE' && "animate-[glitch_0.3s_ease-in-out_infinite]"
      )}>
        {/* Mobile Jump to Agent Button */}
      <div className="lg:hidden fixed bottom-6 right-6 z-[100]">
        <button 
          onClick={() => document.getElementById('initiate-live-link-button')?.scrollIntoView({ behavior: 'smooth' })}
          className="w-12 h-12 bg-indigo-600 rounded-full shadow-2xl flex items-center justify-center animate-bounce border border-indigo-400/50"
        >
          <Radio className="w-6 h-6 text-white" />
        </button>
      </div>

      {/* System Status Bar */}
      <div className="bg-indigo-600/20 border-b border-indigo-500/30 px-6 py-1.5 flex items-center justify-between overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-4 text-[9px] uppercase tracking-widest font-bold">
          <span className="text-white/40">Modules:</span>
          <div className="flex items-center gap-1.5 text-emerald-400">
            <div className="w-1 h-1 rounded-full bg-emerald-400" />
            Simulation
          </div>
          <div className="flex items-center gap-1.5 text-emerald-400">
            <div className="w-1 h-1 rounded-full bg-emerald-400" />
            Telemetry
          </div>
          <div className="flex items-center gap-1.5 text-emerald-400">
            <div className="w-1 h-1 rounded-full bg-emerald-400" />
            AI_Mediator
          </div>
          <div className="flex items-center gap-1.5 text-indigo-400">
            <div className="w-1 h-1 rounded-full bg-indigo-400 animate-pulse" />
            Live_Agent_Ready
          </div>
          <div className="flex items-center gap-1.5 text-white/60 font-mono">
            <span className="text-indigo-400">Rounds:</span> {rounds}
          </div>
          <div className="flex items-center gap-3 ml-4 border-l border-white/10 pl-4">
            <span className="text-white/40">Swarm_Health:</span>
            <div className="flex items-end gap-0.5 h-3">
              {[...Array(8)].map((_, i) => (
                <motion.div
                  key={i}
                  className="w-0.5 bg-emerald-500/60"
                  animate={{ 
                    height: activeAlert === 'NONE' ? [4, 12, 4] : [2, 6, 2],
                    backgroundColor: activeAlert === 'NONE' ? '#10b981' : '#f43f5e'
                  }}
                  transition={{ 
                    repeat: Infinity, 
                    duration: 0.8, 
                    delay: i * 0.1,
                    ease: "easeInOut"
                  }}
                />
              ))}
            </div>
            <span className={cn(
              "text-[10px] font-mono",
              activeAlert === 'NONE' ? "text-emerald-400" : "text-rose-400"
            )}>
              {activeAlert === 'NONE' ? "OPTIMAL" : "DEGRADED"}
            </span>
          </div>
        </div>
          <div className="text-[9px] text-white/30 font-mono flex items-center gap-4">
            <button 
              onClick={signOut}
              className="flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <LogOut className="w-3 h-3" />
              {user?.email}
            </button>
            <span>v2.4.0-STABLE // {new Date().toISOString().split('T')[0]}</span>
          </div>
        </div>

      {/* Header */}
      <header className="border-b border-white/5 bg-black/40 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-[1600px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Box className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">SwarmGuard AI</h1>
              <p className="text-[10px] text-white/40 uppercase tracking-[0.2em] font-medium">Autonomous Logistics Mediator</p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-8 text-xs font-medium text-white/50">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-emerald-500" />
                <span>5 Active Nodes</span>
              </div>
              <div className="flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-indigo-400" />
                <span>Honey Encryption Active</span>
              </div>
            </div>
            <button 
              onClick={resetSimulation}
              className="p-2 hover:bg-white/5 rounded-lg transition-colors text-white/60 hover:text-white"
              title="Reset Simulation"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6 grid grid-cols-12 gap-6 h-[calc(100vh-80px)]">
        {/* Left Column: Simulation & Logs */}
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-6 h-full">
          {/* Simulation Area */}
          <div className="flex-1 min-h-[400px] relative group">
            <SwarmSimulation robots={robots} activeAlert={activeAlert} />
            
            {/* Overlay Info */}
            <div className="absolute bottom-6 left-6 right-6 flex justify-between items-end pointer-events-none">
              <div className="space-y-2">
                <div className="flex gap-2">
                  {robots.map(r => (
                    <div key={r.id} className="flex items-center gap-1.5 px-2 py-1 bg-black/60 backdrop-blur-md rounded-md border border-white/10">
                      <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: r.color }} />
                      <span className="text-[9px] font-mono text-white/70">{r.id}</span>
                    </div>
                  ))}
                </div>
              </div>
              
              <AnimatePresence>
                {activeAlert !== 'NONE' && (
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    className="px-4 py-2 bg-red-500/20 backdrop-blur-md border border-red-500/30 rounded-lg flex items-center gap-3"
                  >
                    <AlertCircle className="w-4 h-4 text-red-500 animate-pulse" />
                    <span className="text-xs font-bold text-red-200 uppercase tracking-wider">
                      {activeAlert} DETECTED
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Logs */}
          <div className="h-1/3 min-h-[200px]">
            <LogPanel logs={logs} />
          </div>
        </div>

        {/* Right Column: AI & Security */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-6 h-full overflow-y-auto pr-1 custom-scrollbar">
          <div className="shrink-0">
            <LiveAgentPanel activeAlert={activeAlert} onCommand={handleLiveCommand} />
          </div>

          <div className="shrink-0">
            <AIResolutionPanel onResolve={handleAIResolution} isDeadlocked={activeAlert !== 'NONE'} activeAlert={activeAlert} />
          </div>
          
          <div className="shrink-0">
            <HoneyEncryptionPanel />
          </div>

          {/* Info Card */}
          <div className="p-5 bg-white/5 rounded-2xl border border-white/10">
            <div className="flex items-center gap-2 mb-3">
              <Info className="w-4 h-4 text-indigo-400" />
              <h4 className="text-sm font-semibold">System Overview</h4>
            </div>
            <p className="text-xs text-white/40 leading-relaxed">
              SwarmGuard AI utilizes Gemini 1.5 Flash for real-time multimodal reasoning. When robots encounter physical or logical obstructions, vision data is processed to determine the optimal recovery path.
            </p>
          </div>
        </div>
      </main>
    </div>

      {/* Global Styles for Scrollbar */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}</style>
      </div>
    </ErrorBoundary>
  );
}
