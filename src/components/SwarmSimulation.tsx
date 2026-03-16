import React, { useEffect, useRef, useState } from 'react';
import { Robot, Position, AlertType } from '../types';

interface SwarmSimulationProps {
  robots: Robot[];
  activeAlert: AlertType;
  onRobotClick?: (robot: Robot) => void;
}

export const SwarmSimulation: React.FC<SwarmSimulationProps> = ({ robots, activeAlert, onRobotClick }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current?.parentElement) {
        const { clientWidth, clientHeight } = canvasRef.current.parentElement;
        setDimensions({ width: clientWidth, height: clientHeight });
      }
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const render = () => {
      ctx.clearRect(0, 0, dimensions.width, dimensions.height);

      // Draw Grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x <= dimensions.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, dimensions.height);
        ctx.stroke();
      }
      for (let y = 0; y <= dimensions.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(dimensions.width, y);
        ctx.stroke();
      }

      // Draw Static Warehouse Elements (Shelving)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      
      const shelfWidth = 120;
      const shelfHeight = 40;
      const aisles = [100, 300, 500, 700];
      const rows = [100, 250, 400, 550];

      aisles.forEach(x => {
        rows.forEach(y => {
          if (x < dimensions.width && y < dimensions.height) {
            ctx.fillRect(x, y, shelfWidth, shelfHeight);
            ctx.strokeRect(x, y, shelfWidth, shelfHeight);
            
            // Shelf "items"
            ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
            for (let i = 0; i < 3; i++) {
              ctx.fillRect(x + 5 + (i * 40), y + 5, 30, shelfHeight - 10);
            }
            ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
          }
        });
      });

      // Draw Charging Stations
      const stations = [
        { x: 50, y: 50 },
        { x: dimensions.width - 50, y: 50 },
        { x: 50, y: dimensions.height - 50 },
        { x: dimensions.width - 50, y: dimensions.height - 50 }
      ];

      stations.forEach(s => {
        ctx.strokeStyle = '#10b98144';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 25, 0, Math.PI * 2);
        ctx.stroke();
        
        ctx.fillStyle = '#10b98122';
        ctx.beginPath();
        ctx.arc(s.x, s.y, 15, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#10b981';
        ctx.font = 'bold 10px Inter';
        ctx.textAlign = 'center';
        ctx.fillText('⚡', s.x, s.y + 4);
      });

      // Draw Alert Visuals
      if (activeAlert !== 'NONE') {
        const time = Date.now() / 1000;
        
        if (activeAlert === 'INTRUSION') {
          // Draw a pulsing "Intrusion Zone"
          const pulse = Math.sin(time * 5) * 0.5 + 0.5;
          ctx.fillStyle = `rgba(239, 68, 68, ${0.1 * pulse})`;
          ctx.strokeStyle = `rgba(239, 68, 68, ${0.3 * pulse})`;
          ctx.beginPath();
          ctx.arc(dimensions.width / 2, dimensions.height / 2, 100 + pulse * 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          
          ctx.fillStyle = '#ef4444';
          ctx.font = 'bold 12px Inter';
          ctx.fillText('⚠️ UNAUTHORIZED ACCESS', dimensions.width / 2, dimensions.height / 2 - 130);
        } else if (activeAlert === 'SPILL') {
          // Draw a "Spill" area
          ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
          ctx.beginPath();
          ctx.ellipse(300, 400, 60, 40, Math.PI / 4, 0, Math.PI * 2);
          ctx.fill();
          
          // Bubbles
          for (let i = 0; i < 5; i++) {
            const bx = 300 + Math.sin(time + i) * 30;
            const by = 400 + Math.cos(time * 0.5 + i) * 20;
            ctx.fillStyle = `rgba(16, 185, 129, ${0.4 + Math.sin(time + i) * 0.2})`;
            ctx.beginPath();
            ctx.arc(bx, by, 3 + Math.sin(time + i) * 2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (activeAlert === 'THERMAL') {
          // Heat haze effect on a specific robot (let's pick ROBOT_003 or first one)
          const target = robots[2] || robots[0];
          if (target) {
            const { x, y } = target.position;
            const gradient = ctx.createRadialGradient(x, y, 10, x, y, 60);
            gradient.addColorStop(0, 'rgba(249, 115, 22, 0.4)');
            gradient.addColorStop(1, 'transparent');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(x, y, 60 + Math.sin(time * 10) * 5, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (activeAlert === 'OBSTACLE') {
          // Draw a fallen crate blocking a path
          ctx.fillStyle = '#78350f';
          ctx.strokeStyle = '#451a03';
          ctx.lineWidth = 2;
          const ox = 500, oy = 300;
          ctx.fillRect(ox - 20, oy - 20, 40, 40);
          ctx.strokeRect(ox - 20, oy - 20, 40, 40);
          // X on the crate
          ctx.beginPath();
          ctx.moveTo(ox - 15, oy - 15);
          ctx.lineTo(ox + 15, oy + 15);
          ctx.moveTo(ox + 15, oy - 15);
          ctx.lineTo(ox - 15, oy + 15);
          ctx.stroke();
          
          ctx.fillStyle = '#f59e0b';
          ctx.font = 'bold 12px Inter';
          ctx.fillText('🚧 PATH OBSTRUCTION', ox, oy - 30);
        } else if (activeAlert === 'BATTERY_LOW') {
          const target = robots[1] || robots[0];
          if (target) {
            const { x, y } = target.position;
            ctx.fillStyle = '#ef4444';
            ctx.font = '14px Inter';
            ctx.fillText('🪫', x, y - 35 + Math.sin(time * 10) * 5);
          }
        } else if (activeAlert === 'NETWORK_OFFLINE') {
          // Glitch effect
          ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
          for (let i = 0; i < 10; i++) {
            ctx.fillRect(Math.random() * dimensions.width, Math.random() * dimensions.height, Math.random() * 100, 2);
          }
          ctx.fillStyle = '#6366f1';
          ctx.font = 'bold 14px JetBrains Mono';
          ctx.fillText('NO_SIGNAL // RECONNECTING...', dimensions.width / 2, 50);
        }
      }

      // Draw Robots
      robots.forEach((robot) => {
        const { x, y } = robot.position;
        
        // Draw Path
        if (robot.path.length > 0) {
          ctx.beginPath();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = robot.color + '44';
          ctx.moveTo(x, y);
          robot.path.forEach(p => ctx.lineTo(p.x, p.y));
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Draw Robot Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(x, y + 5, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Draw Robot Body
        ctx.fillStyle = robot.status === 'deadlock' ? '#ff0000' : robot.color;
        
        // Robot Base (Square with rounded corners)
        const size = 24;
        ctx.save();
        ctx.translate(x, y);
        
        // Calculate rotation based on target
        const dx = robot.target.x - x;
        const dy = robot.target.y - y;
        const angle = Math.atan2(dy, dx);
        ctx.rotate(angle);

        // Body
        ctx.fillRect(-size/2, -size/2, size, size);
        
        // "Front" indicator
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(size/2 - 4, -size/2 + 2, 4, size - 4);
        
        ctx.restore();

        // Status Ring
        if (robot.status === 'deadlock' || activeAlert === 'THERMAL') {
          ctx.shadowBlur = 15;
          ctx.shadowColor = robot.status === 'deadlock' ? '#ff0000' : '#f97316';
          ctx.strokeStyle = robot.status === 'deadlock' ? '#ff0000' : '#f97316';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 18 + Math.sin(Date.now() / 200) * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // ID Label
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px JetBrains Mono';
        ctx.textAlign = 'center';
        ctx.fillText(robot.id, x, y - 22);
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animationFrameId);
  }, [robots, dimensions, activeAlert]);

  return (
    <div className="w-full h-full bg-[#0a0a0a] rounded-xl overflow-hidden border border-white/10 relative">
      <canvas
        ref={canvasRef}
        width={dimensions.width}
        height={dimensions.height}
        className="block"
      />
      <div className="absolute top-4 left-4 flex gap-2">
        <div className="px-3 py-1 bg-black/50 backdrop-blur-md rounded-full border border-white/10 text-[10px] uppercase tracking-wider text-white/70">
          Live Swarm Feed
        </div>
        <div className="px-3 py-1 bg-emerald-500/20 backdrop-blur-md rounded-full border border-emerald-500/30 text-[10px] uppercase tracking-wider text-emerald-400 flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          System Online
        </div>
      </div>
    </div>
  );
};
