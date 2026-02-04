
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AppStatus, TranslationResult } from './types';
import { translateASL, generateSpeech, playRawAudio } from './services/geminiService';

const RECORDING_DURATION = 5000; // 5 seconds
const FRAME_CAPTURE_RATE = 500; // Capture a frame every 500ms (10 frames total)

const App: React.FC = () => {
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [results, setResults] = useState<TranslationResult[]>([]);
  const [currentProgress, setCurrentProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const framesRef = useRef<string[]>([]);
  const recordingIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 1280, height: 720, facingMode: 'user' } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError("Failed to access camera. Please check permissions.");
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }
  };

  const captureFrame = useCallback(() => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        ctx.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        framesRef.current.push(dataUrl);
      }
    }
  }, []);

  const startTranslation = async () => {
    if (status !== AppStatus.IDLE) return;

    setStatus(AppStatus.RECORDING);
    framesRef.current = [];
    setCurrentProgress(0);
    setError(null);

    const startTime = Date.now();
    
    recordingIntervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      setCurrentProgress((elapsed / RECORDING_DURATION) * 100);
      captureFrame();

      if (elapsed >= RECORDING_DURATION) {
        stopRecording();
      }
    }, FRAME_CAPTURE_RATE);
  };

  const stopRecording = async () => {
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }

    setStatus(AppStatus.PROCESSING);
    setCurrentProgress(100);

    try {
      const text = await translateASL(framesRef.current);
      const audioBase64 = await generateSpeech(text);
      
      const newResult: TranslationResult = {
        id: Math.random().toString(36).substr(2, 9),
        timestamp: new Date(),
        text,
        audioData: audioBase64
      };

      setResults(prev => [newResult, ...prev]);
      playRawAudio(audioBase64);
      setStatus(AppStatus.IDLE);
    } catch (err) {
      console.error(err);
      setError("Translation failed. Please try again.");
      setStatus(AppStatus.ERROR);
      setTimeout(() => setStatus(AppStatus.IDLE), 3000);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center p-4 md:p-8">
      {/* Header */}
      <header className="w-full max-w-5xl flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg">
            <i className="fas fa-sign-language text-2xl"></i>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Echo-Sign</h1>
            <p className="text-sm text-slate-500 font-medium">ASL to Speech Translator</p>
          </div>
        </div>
        <div className="hidden md:block">
          <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-semibold border border-emerald-200">
            Powered by Gemini 3 Flash
          </span>
        </div>
      </header>

      <main className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Camera & Controls */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <div className="relative group overflow-hidden rounded-3xl bg-slate-200 shadow-2xl aspect-video border-4 border-white">
            <video 
              ref={videoRef} 
              autoPlay 
              muted 
              playsInline 
              className="w-full h-full object-cover"
            />
            
            {/* Overlay for recording status */}
            {status === AppStatus.RECORDING && (
              <div className="absolute inset-0 bg-black/20 flex flex-col items-center justify-center">
                <div className="bg-red-600 animate-pulse w-4 h-4 rounded-full mb-4 shadow-[0_0_15px_rgba(220,38,38,1)]"></div>
                <span className="text-white font-bold text-xl uppercase tracking-widest drop-shadow-md">Recording Signs...</span>
              </div>
            )}

            {/* Progress Bar */}
            {status !== AppStatus.IDLE && (
               <div className="absolute bottom-0 left-0 w-full h-1.5 bg-slate-300/50">
                <div 
                  className={`h-full transition-all duration-300 ${status === AppStatus.PROCESSING ? 'bg-blue-500 animate-pulse' : 'bg-red-500'}`}
                  style={{ width: `${currentProgress}%` }}
                ></div>
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" />
          </div>

          <div className="flex flex-col items-center justify-center p-6 bg-white rounded-3xl shadow-sm border border-slate-100">
            <button 
              onClick={startTranslation}
              disabled={status !== AppStatus.IDLE}
              className={`
                relative flex items-center justify-center gap-4 px-12 py-5 rounded-2xl text-xl font-bold transition-all transform active:scale-95
                ${status === AppStatus.IDLE 
                  ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-xl shadow-blue-200 hover:-translate-y-1' 
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'}
              `}
            >
              {status === AppStatus.RECORDING ? (
                <>
                  <i className="fas fa-stop text-red-500 animate-pulse"></i>
                  Capturing...
                </>
              ) : status === AppStatus.PROCESSING ? (
                <>
                  <i className="fas fa-spinner fa-spin text-blue-600"></i>
                  Translating...
                </>
              ) : (
                <>
                  <i className="fas fa-microphone-lines"></i>
                  Start 5s Sign
                </>
              )}
            </button>
            <p className="mt-4 text-slate-400 text-sm">
              Press and perform a sign gesture for 5 seconds.
            </p>
          </div>
        </div>

        {/* Right: Results & History */}
        <div className="flex flex-col gap-6">
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 flex-1 overflow-hidden flex flex-col min-h-[400px]">
            <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
              <i className="fas fa-history text-slate-400"></i>
              Translation History
            </h2>
            
            <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
              {results.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 text-center py-10">
                  <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                    <i className="fas fa-comment-slash text-2xl"></i>
                  </div>
                  <p>No translations yet.<br/>Signs will appear here.</p>
                </div>
              ) : (
                results.map((result) => (
                  <div key={result.id} className="group p-4 rounded-2xl bg-slate-50 border border-slate-100 hover:border-blue-200 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        {result.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <button 
                        onClick={() => result.audioData && playRawAudio(result.audioData)}
                        className="text-blue-600 hover:text-blue-800 transition-colors"
                      >
                        <i className="fas fa-volume-up"></i>
                      </button>
                    </div>
                    <p className="text-slate-700 font-medium leading-relaxed">
                      "{result.text}"
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Quick Tips */}
          <div className="bg-blue-50 rounded-2xl p-4 border border-blue-100">
            <h3 className="text-xs font-bold text-blue-700 uppercase tracking-widest mb-2">Pro Tips</h3>
            <ul className="text-xs text-blue-600 space-y-1">
              <li>• Ensure good lighting on your hands</li>
              <li>• Stay centered in the camera frame</li>
              <li>• Move at a natural conversational speed</li>
            </ul>
          </div>
        </div>
      </main>

      {/* Error Toast */}
      {error && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-red-600 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 animate-bounce">
          <i className="fas fa-exclamation-circle"></i>
          <span className="font-medium">{error}</span>
        </div>
      )}

      {/* Footer Branding */}
      <footer className="mt-12 text-slate-400 text-sm font-medium">
        Designed for accessibility • Built with Gemini AI
      </footer>
    </div>
  );
};

export default App;
