"use client";

import { Check } from "lucide-react";
import { CAPTURE_ANGLES } from "@/lib/types";

interface CaptureProgressProps {
  currentStep: number;
  completedSteps: number[];
}

export function CaptureProgress({ currentStep, completedSteps }: CaptureProgressProps) {
  return (
    <div className="w-full max-w-md mx-auto">
      <div className="flex items-center justify-between">
        {CAPTURE_ANGLES.map((angle, index) => {
          const isCompleted = completedSteps.includes(index);
          const isCurrent = currentStep === index;
          
          return (
            <div key={angle.id} className="flex flex-col items-center">
              {/* Step indicator */}
              <div
                className={`
                  w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium
                  transition-all duration-300
                  ${isCompleted 
                    ? "bg-green-500 text-white" 
                    : isCurrent 
                      ? "bg-primary text-primary-foreground ring-4 ring-primary/30" 
                      : "bg-muted text-muted-foreground"
                  }
                `}
              >
                {isCompleted ? <Check className="w-5 h-5" /> : index + 1}
              </div>
              
              {/* Label */}
              <span 
                className={`
                  mt-2 text-xs font-medium text-center
                  ${isCurrent ? "text-primary" : "text-muted-foreground"}
                `}
              >
                {angle.label}
              </span>
            </div>
          );
        })}
      </div>
      
      {/* Progress line */}
      <div className="relative mt-4">
        <div className="absolute top-0 left-0 right-0 h-1 bg-muted rounded-full" />
        <div 
          className="absolute top-0 left-0 h-1 bg-green-500 rounded-full transition-all duration-500"
          style={{ width: `${(completedSteps.length / CAPTURE_ANGLES.length) * 100}%` }}
        />
      </div>
    </div>
  );
}
