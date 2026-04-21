"use client";

interface FaceOvalOverlayProps {
  instruction: string;
  angleIcon: string;
}

export function FaceOvalOverlay({ instruction, angleIcon }: FaceOvalOverlayProps) {
  return (
    <div className="absolute inset-0 pointer-events-none">
      {/* Semi-transparent overlay with oval cutout */}
      <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <mask id="oval-mask">
            <rect x="0" y="0" width="100" height="100" fill="white" />
            <ellipse cx="50" cy="45" rx="22" ry="30" fill="black" />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100"
          height="100"
          fill="rgba(0, 0, 0, 0.5)"
          mask="url(#oval-mask)"
        />
        {/* Oval border */}
        <ellipse
          cx="50"
          cy="45"
          rx="22"
          ry="30"
          fill="none"
          stroke="#22c55e"
          strokeWidth="0.5"
          strokeDasharray="2,1"
        />
      </svg>
      
      {/* Instruction text at bottom */}
      <div className="absolute bottom-4 left-0 right-0 text-center">
        <div className="inline-flex items-center gap-2 bg-background/90 backdrop-blur-sm px-4 py-2 rounded-full border">
          <span className="text-2xl">{angleIcon}</span>
          <span className="text-sm font-medium text-foreground">{instruction}</span>
        </div>
      </div>
    </div>
  );
}
