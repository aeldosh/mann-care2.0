import React, { useEffect, useRef, useState } from 'react';

interface HeartRateDisplayProps {
  baseBPM?: number;
}

const HeartRateDisplay: React.FC<HeartRateDisplayProps> = ({ baseBPM = 72 }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [currentBPM, setCurrentBPM] = useState(baseBPM);
  
  // State machine for beat-driven logic
  const stateRef = useRef({
    waveformBuffer: [] as number[],
    lastBeatTime: 0,
    lastBPMUpdateTime: 0,
    targetBPM: baseBPM,
    canvasWidth: 0,
    canvasHeight: 0,
    beatCount: 0, // Track beat number for variation
    baselineOffset: 0, // Subtle baseline drift
    lastAmplitudeVariation: 1, // Amplitude multiplier for current beat
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const state = stateRef.current;

    // ============================================================================
    // SETUP: Initialize canvas and waveform buffer
    // ============================================================================
    const resizeCanvas = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      state.canvasWidth = canvas.offsetWidth;
      state.canvasHeight = canvas.offsetHeight;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Initialize waveform buffer with baseline (0)
    state.waveformBuffer = Array(state.canvasWidth).fill(0);
    state.lastBeatTime = Date.now();
    state.lastBPMUpdateTime = Date.now();

    // ============================================================================
    // WAVEFORM GENERATOR: Create physiologically realistic ECG heartbeat shape
    // ============================================================================
    const generateHeartbeatWaveform = (samplesPerBeat: number, amplitudeVariation: number = 1): number[] => {
      const waveform: number[] = [];
      const sampleCount = Math.ceil(samplesPerBeat);

      for (let i = 0; i < sampleCount; i++) {
        const phase = i / sampleCount; // 0 to 1 (one complete beat cycle)

        let value = 0;

        // Baseline + P wave (atrial contraction) - 0-10% of cycle
        if (phase < 0.1) {
          const t = phase / 0.1;
          value = Math.sin(t * Math.PI) * 0.2; // Small, smooth rise
        }
        // PR interval (isoelectric line) - 10-20%
        else if (phase < 0.2) {
          value = 0;
        }
        // QRS complex (ventricular contraction) - 20-35%
        // This is the sharp, distinctive spike
        else if (phase < 0.35) {
          const t = (phase - 0.2) / 0.15;
          if (t < 0.5) {
            // Q wave (small negative)
            value = -0.1 * Math.sin(t * Math.PI);
          } else {
            // R wave (sharp positive spike) - the main beat
            value = Math.sin((t - 0.5) * Math.PI * 2) * 0.9;
          }
        }
        // ST segment - 35-45%
        else if (phase < 0.45) {
          value = 0;
        }
        // T wave (repolarization) - 45-65%
        else if (phase < 0.65) {
          const t = (phase - 0.45) / 0.2;
          value = Math.sin(t * Math.PI) * 0.3; // Larger, rounded hump
        }
        // Return to baseline - 65-100%
        else {
          value = 0;
        }

        // Apply amplitude variation (natural Heart Rate Variability)
        value *= amplitudeVariation;

        waveform.push(value);
      }

      return waveform;
    };

    // ============================================================================
    // BEAT TIMER: Triggers waveform updates at BPM intervals
    // ============================================================================
    const processBeat = () => {
      const now = Date.now();
      const beatInterval = 60000 / state.targetBPM; // ms per beat
      
      // Add natural variation to beat interval (±15ms) - makes rhythm feel organic
      const naturalVariation = (Math.random() - 0.5) * 30; // -15 to +15ms
      const actualBeatInterval = beatInterval + naturalVariation;

      // Check if enough time has passed for next beat
      if (now - state.lastBeatTime >= actualBeatInterval) {
        // Generate new heartbeat waveform samples
        // Use pixel-per-sample rate for smooth scrolling
        const samplesPerBeat = Math.ceil((state.canvasWidth * beatInterval) / 5000); // Adjust divisor for speed
        
        // Natural Heart Rate Variability: each beat has slightly different amplitude
        // Range: 0.92 to 1.08 (±8% variation)
        const amplitudeVariation = 0.92 + Math.random() * 0.16;
        state.lastAmplitudeVariation = amplitudeVariation;
        
        const beatWaveform = generateHeartbeatWaveform(samplesPerBeat, amplitudeVariation);

        // Add new beat samples to buffer, shift old data left
        beatWaveform.forEach(sample => {
          // Add subtle baseline drift (waveform creep): ±0.02 per sample
          const driftFactor = (Math.random() - 0.5) * 0.002;
          state.baselineOffset += driftFactor;
          state.baselineOffset = Math.max(-0.05, Math.min(0.05, state.baselineOffset)); // Clamp drift
          
          state.waveformBuffer.shift();
          state.waveformBuffer.push(sample + state.baselineOffset);
        });

        state.beatCount++;
        state.lastBeatTime = now;
      }

      // ========================================================================
      // BPM UPDATE: Change BPM every 3-5 seconds (slow, realistic)
      // ========================================================================
      if (now - state.lastBPMUpdateTime >= 3500 + Math.random() * 1500) {
        // Change BPM by ±1-3 BPM for natural variation
        const variation = (Math.random() * 4 - 2); // -2 to +2
        const newBPM = Math.max(60, Math.min(85, state.targetBPM + variation));
        state.targetBPM = newBPM;
        setCurrentBPM(Math.round(newBPM));
        state.lastBPMUpdateTime = now;
      }
    };

    // ============================================================================
    // CANVAS RENDERER: Draw the scrolling waveform (smooth 60fps)
    // ============================================================================
    const render = () => {
      // Clear canvas with background
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(0, 0, state.canvasWidth, state.canvasHeight);

      // Draw subtle grid (optional, mimics hospital monitor)
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 0.5;
      const gridSize = 25;
      for (let i = 0; i < state.canvasWidth; i += gridSize) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, state.canvasHeight);
        ctx.stroke();
      }

      // Draw the waveform
      ctx.strokeStyle = '#dc2626'; // Red, hospital-style
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const centerY = state.canvasHeight / 2;
      const amplitude = state.canvasHeight * 0.3; // Scale waveform to fit vertically

      state.waveformBuffer.forEach((value, index) => {
        const x = index;
        const y = centerY - value * amplitude;

        if (index === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });

      ctx.stroke();
    };

    // ============================================================================
    // MAIN ANIMATION LOOP: 60fps render + beat-driven logic
    // ============================================================================
    let animationFrameId: number;

    const animate = () => {
      processBeat(); // Check for beat trigger (low CPU, event-driven)
      render(); // Smooth 60fps rendering
      animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [baseBPM]);

  return (
    <div className="bg-card rounded-2xl p-4 shadow-card">
      {/* Header with BPM display */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Heart Rate Monitor</h3>
          <p className="text-xs text-muted-foreground">Real-time waveform (simulated data)</p>
        </div>
        <div className="text-right">
          <div className="text-4xl font-bold text-destructive">{currentBPM}</div>
          <div className="text-xs text-muted-foreground">BPM</div>
        </div>
      </div>

      {/* Canvas waveform display */}
      <canvas
        ref={canvasRef}
        className="w-full border border-border rounded-lg bg-background"
        style={{ height: '200px' }}
      />

      {/* Baseline indicator */}
      <p className="text-xs text-muted-foreground mt-2">Healthy resting rate • Updates every 3-5 seconds</p>
    </div>
  );
};

export default HeartRateDisplay;