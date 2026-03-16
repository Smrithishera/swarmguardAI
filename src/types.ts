export interface Position {
  x: number;
  y: number;
}

export type RobotStatus = 'idle' | 'moving' | 'deadlock' | 'resolved' | 'error' | 'emergency';

export type AlertType = 'NONE' | 'DEADLOCK' | 'INTRUSION' | 'THERMAL' | 'SPILL' | 'OBSTACLE' | 'BATTERY_LOW' | 'NETWORK_OFFLINE';

export interface Robot {
  id: string;
  position: Position;
  target: Position;
  status: RobotStatus;
  color: string;
  path: Position[];
}

export interface TelemetryLog {
  timestamp: string;
  robotId: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'success';
}

export interface LiveAgentState {
  isActive: boolean;
  isListening: boolean;
  lastTranscript: string;
  agentResponse: string;
  mode: 'safety' | 'logistics' | 'security';
}
