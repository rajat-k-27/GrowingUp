"use client";

import { useState, useRef, useEffect } from "react";
import { Play, Pause } from "lucide-react";

export default function AudioPlayer({ src, duration: initialDuration = 0 }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(initialDuration || 0);
  const [isError, setIsError] = useState(false);
  const audioRef = useRef(null);

  const isValidSrc = !!(src && typeof src === "string" && !src.includes("SIMULATED_VOICE"));

  useEffect(() => {
    setIsError(false);
    setIsPlaying(false);
    setProgress(0);
  }, [src]);

  useEffect(() => {
    if (initialDuration > 0) {
      setDuration(initialDuration);
    }
  }, [initialDuration]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const setAudioData = () => {
      if (audio.duration === Infinity || isNaN(audio.duration)) {
        setDuration(0);
      } else {
        setDuration(audio.duration);
      }
    };

    const setAudioTime = () => {
      setProgress(audio.currentTime);
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setProgress(0);
    };

    audio.addEventListener("loadedmetadata", setAudioData);
    audio.addEventListener("timeupdate", setAudioTime);
    audio.addEventListener("ended", handleEnded);
    
    // Fallback for duration if loadedmetadata gives Infinity (common with blob URLs)
    audio.addEventListener("durationchange", setAudioData);

    return () => {
      audio.removeEventListener("loadedmetadata", setAudioData);
      audio.removeEventListener("timeupdate", setAudioTime);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("durationchange", setAudioData);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play()
        .then(() => setIsPlaying(true))
        .catch(e => {
          console.warn("Audio playback failed:", e?.message);
          setIsError(true);
          setIsPlaying(false);
        });
    }
  };

  const handleSeek = (e) => {
    const audio = audioRef.current;
    if (!audio) return;
    
    const newTime = (e.target.value / 100) * (duration || 1);
    audio.currentTime = newTime;
    setProgress(newTime);
  };

  const formatTime = (time) => {
    if (isNaN(time) || time === Infinity) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex items-center gap-3 bg-[#111] rounded-full px-4 py-2 border border-gray-800 w-full max-w-[260px] shadow-lg">
      <audio 
        ref={audioRef} 
        src={isValidSrc ? src : undefined} 
        preload="metadata" 
        onError={() => setIsError(true)}
      />
      
      <button 
        onClick={togglePlay}
        disabled={!isValidSrc || isError}
        className="w-10 h-10 flex-shrink-0 flex items-center justify-center bg-blue-500 disabled:bg-gray-700 text-white rounded-full hover:bg-blue-600 transition-colors shadow-md cursor-pointer disabled:cursor-not-allowed"
      >
        {isPlaying ? <Pause size={18} className="fill-current" /> : <Play size={18} className="fill-current ml-1" />}
      </button>

      <div className="flex flex-col flex-1 justify-center min-w-0 pt-1">
        <input 
          type="range" 
          min="0" 
          max="100" 
          value={duration ? (progress / duration) * 100 : 0} 
          onChange={handleSeek}
          className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500 focus:outline-none"
          style={{ WebkitAppearance: 'none' }}
        />
        <div className="flex justify-between text-[10px] text-gray-500 font-sans tracking-wide mt-1 px-0.5">
          <span>{formatTime(progress)}</span>
          <span>{duration ? formatTime(duration) : "0:00"}</span>
        </div>
      </div>
    </div>
  );
}
