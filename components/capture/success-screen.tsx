"use client";

import { CheckCircle, ExternalLink, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CAPTURE_ANGLES } from "@/lib/types";

interface SuccessScreenProps {
  userName: string;
  uploadedUrls: string[];
  onReset: () => void;
}

export function SuccessScreen({ userName, uploadedUrls, onReset }: SuccessScreenProps) {
  return (
    <div className="flex flex-col items-center gap-6 py-8">
      {/* Success icon */}
      <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
        <CheckCircle className="w-12 h-12 text-green-500" />
      </div>

      <div className="text-center">
        <h2 className="text-2xl font-bold text-foreground">Өгөгдөл цуглуулагдлаа!</h2>
        <p className="text-muted-foreground mt-2">
          Баярлалаа, <span className="font-semibold">{userName}</span>! Бүх {uploadedUrls.length} зураг амжилттай байршуулагдлаа.
        </p>
      </div>

      {/* Uploaded images grid */}
      <div className="w-full max-w-lg">
        <h3 className="text-sm font-medium text-muted-foreground mb-3">Байршуулсан зургууд</h3>
        <div className="grid grid-cols-4 gap-2">
          {uploadedUrls.map((url, index) => (
            <Card key={index} className="overflow-hidden">
              <CardContent className="p-0">
                <a href={url} target="_blank" rel="noopener noreferrer" className="block group relative">
                  <img
                    src={url}
                    alt={CAPTURE_ANGLES[index]?.label || `Зураг ${index + 1}`}
                    className="w-full aspect-square object-cover"
                  />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <ExternalLink className="w-4 h-4 text-white" />
                  </div>
                </a>
                <p className="text-xs text-center py-1 text-muted-foreground truncate px-1">
                  {CAPTURE_ANGLES[index]?.label}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-3 mt-4">
        <Button onClick={onReset} variant="outline">
          <RotateCcw className="w-4 h-4 mr-2" />
          Өөр хүний зураг авах
        </Button>
      </div>
    </div>
  );
}
