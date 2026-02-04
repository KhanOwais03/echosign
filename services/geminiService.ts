
import { GoogleGenAI, Modality } from "@google/genai";

const getAIClient = () => new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

export const translateASL = async (images: string[]): Promise<string> => {
  const ai = getAIClient();
  
  // Use a sequence of images to represent the 5-second video snippet
  const imageParts = images.map(data => ({
    inlineData: {
      mimeType: 'image/jpeg',
      data: data.split(',')[1] // remove data:image/jpeg;base64,
    }
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: {
      parts: [
        ...imageParts,
        { text: "You are a professional ASL interpreter. Above is a series of frames from a 5-second video of someone signing. Please translate the signs into a clear, natural English sentence. If no clear sign is recognized, return a likely greeting or state 'Ready for signs'." }
      ]
    },
    config: {
      temperature: 0.1, // Keep it precise
    }
  });

  return response.text?.trim() || "Translation failed. Please try again.";
};

export const generateSpeech = async (text: string): Promise<string> => {
  const ai = getAIClient();
  
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `Say clearly: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  return base64Audio || '';
};

// Audio Decoding Helper
export const playRawAudio = async (base64Audio: string) => {
  if (!base64Audio) return;
  
  const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
  const binaryString = atob(base64Audio);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  const dataInt16 = new Int16Array(bytes.buffer);
  const buffer = audioContext.createBuffer(1, dataInt16.length, 24000);
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < dataInt16.length; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }

  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.connect(audioContext.destination);
  source.start();
};
