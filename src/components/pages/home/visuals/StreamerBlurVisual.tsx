import { EyeOff, Video, Sparkles } from 'lucide-react';

export const StreamerBlurVisual = () => (
  <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
    <div className="absolute inset-0 bg-gradient-to-br from-teal-500/20 to-green-600/20 rounded-xl" />
    <div className="relative flex flex-col items-center gap-3">
      <div className="relative">
        <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-teal-500 to-green-600 flex items-center justify-center shadow-lg">
          <Video className="w-10 h-10 text-white" />
        </div>
        <div className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow-md">
          <EyeOff className="w-4 h-4 text-teal-600" />
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-white/80 text-sm font-medium">
        <Sparkles className="w-4 h-4" />
        <span>AI Blur</span>
      </div>
    </div>
  </div>
);
