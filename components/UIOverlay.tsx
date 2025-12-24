import React, { useState, useRef, useEffect } from 'react';

interface UIOverlayProps {
  visible: boolean;
  toggleUI: () => void;
  status: string;
}

const UIOverlay: React.FC<UIOverlayProps> = ({ visible, toggleUI, status }) => {
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    // Attempt to autoplay music on mount
    const playMusic = async () => {
      if (audioRef.current) {
        try {
          audioRef.current.volume = 0.3; // Set volume to 30% so it's not too loud
          await audioRef.current.play();
          setIsMusicPlaying(true);
        } catch (err) {
          console.warn("Autoplay blocked by browser policy. Interaction required.", err);
          setIsMusicPlaying(false);
        }
      }
    };

    // Small delay to ensure page interaction or load completion
    const timer = setTimeout(playMusic, 1000);
    return () => clearTimeout(timer);
  }, []);

  const toggleMusic = () => {
    if (!audioRef.current) return;
    if (isMusicPlaying) {
      audioRef.current.pause();
      setIsMusicPlaying(false);
    } else {
      audioRef.current.play();
      setIsMusicPlaying(true);
    }
  };

  // Helper to trigger file upload
  const handleUploadClick = () => {
    document.getElementById('file-input')?.click();
  };

  return (
    <>
      {/* Background Audio */}
      <audio 
        ref={audioRef} 
        loop 
        preload="auto" 
        src="https://upload.wikimedia.org/wikipedia/commons/e/e0/Jingle_Bells_by_Kevin_MacLeod.ogg" 
      />

      {/* Top Right Controls Group */}
      <div className={`absolute top-8 right-8 z-50 flex flex-col gap-4 transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-30 hover:opacity-100'}`}>
        
        {/* Fullscreen Toggle Button */}
        <button 
          onClick={toggleUI}
          className="w-10 h-10 rounded-full border border-[#3FD7C4] text-[#3FD7C4] flex items-center justify-center text-xl hover:bg-[#3FD7C4] hover:text-[#0b1c2d] transition-all duration-300 shadow-[0_0_10px_rgba(63,215,196,0.2)]"
          title="Toggle Immersive Mode"
        >
          ⛶
        </button>

        {/* Music Toggle Button */}
        <button 
          onClick={toggleMusic}
          className={`w-10 h-10 rounded-full border border-[#3FD7C4] flex items-center justify-center text-lg transition-all duration-500 ${isMusicPlaying ? 'bg-[#3FD7C4] text-[#0b1c2d] shadow-[0_0_20px_rgba(63,215,196,0.8)] animate-pulse' : 'text-[#3FD7C4] hover:bg-[#3FD7C4] hover:text-[#0b1c2d]'}`}
          title={isMusicPlaying ? "Pause Music" : "Play Music"}
        >
          {isMusicPlaying ? '♫' : '✕'}
        </button>
      </div>

      {/* Main UI Container */}
      <div 
        className={`absolute top-8 left-8 z-30 transition-opacity duration-500 pointer-events-none ${visible ? 'opacity-100' : 'opacity-0'}`}
      >
        {/* Title with Dreamy Cosmic Gradient (White -> Nebula Cyan -> Astral Purple) */}
        <h1 className="text-4xl md:text-5xl font-thin tracking-[0.2em] uppercase mb-4 text-transparent bg-clip-text bg-gradient-to-r from-white via-[#3FD7C4] to-[#6A4C93] drop-shadow-[0_0_10px_rgba(63,215,196,0.5)]">
          Merry Christmas
        </h1>

        {/* Status Text */}
        <div 
          className="text-lg font-bold text-white mb-4 drop-shadow-md"
          dangerouslySetInnerHTML={{ __html: status }}
        />

        {/* Instructions Panel */}
        <div className="max-w-xs bg-[#0b1c2d]/80 backdrop-blur-md border border-white/10 border-l-4 border-l-[#3FD7C4] rounded-lg p-5 text-gray-200 text-sm leading-relaxed shadow-[0_0_20px_rgba(63,215,196,0.1)]">
          <ul className="space-y-2">
            <li>• <span className="text-[#3FD7C4] font-bold">Fist</span> : Gather Tree</li>
            <li>• <span className="text-[#3FD7C4] font-bold">Open Hand</span> : Scatter Stars</li>
            <li>• <span className="text-[#3FD7C4] font-bold">Swipe Right</span> : Spin World</li>
            <li>• <span className="text-[#3FD7C4] font-bold">Pinch</span> : Grab Photo</li>
          </ul>
        </div>

        {/* Buttons (Pointer events re-enabled) */}
        <div className="mt-6 flex flex-col gap-3 pointer-events-auto">
          <button 
            onClick={handleUploadClick}
            className="px-6 py-2.5 rounded-full border border-[#3FD7C4]/50 bg-gradient-to-r from-[#0b1c2d] to-gray-900 text-[#3FD7C4] text-xs tracking-widest uppercase hover:bg-[#3FD7C4] hover:text-[#0b1c2d] hover:shadow-[0_0_20px_rgba(63,215,196,0.6)] transition-all duration-300"
          >
            Upload Photo
          </button>
        </div>
      </div>
      
      {/* Hidden File Input */}
      <input 
        type="file" 
        id="file-input" 
        multiple 
        accept="image/*" 
        className="hidden" 
        onChange={(e) => {
           // This event is handled via a custom event listener in the canvas component
           const event = new CustomEvent('photo-upload', { detail: e.target.files });
           window.dispatchEvent(event);
        }}
      />
    </>
  );
};

export default UIOverlay;