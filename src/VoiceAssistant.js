import React, { useState, useRef } from 'react';
import './VoiceAssistant.css';

const VoiceAssistant = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState('Ready to listen');
  const [transcription, setTranscription] = useState('');
  const [response, setResponse] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [conversationHistory, setConversationHistory] = useState([]);
  
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioPlayerRef = useRef(null);
  const sessionId = useRef(`session-${Date.now()}-en`);

  // Handle language change
  const handleLanguageChange = (language) => {
    if (language !== selectedLanguage && !isRecording && !isProcessing) {
      setSelectedLanguage(language);
      // Create new session ID for the new language
      sessionId.current = `session-${Date.now()}-${language}`;
      // Clear conversation history when switching languages
      setConversationHistory([]);
      setTranscription('');
      setResponse('');
      setStatus('Ready to listen');
    }
  };

  // Start recording audio
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        await processAudio(audioBlob);
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      setStatus('Listening...');
      setTranscription('');
      setResponse('');
    } catch (error) {
      console.error('Error accessing microphone:', error);
      setStatus('Error: Could not access microphone');
    }
  };

  // Stop recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setStatus('Processing...');
      setIsProcessing(true);
    }
  };

  // Process the recorded audio
  const processAudio = async (audioBlob) => {
    try {
      // Step 1: Speech-to-Text
      setStatus('Converting speech to text...');
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.wav');

      const sttResponse = await fetch('http://localhost:8000/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (!sttResponse.ok) {
        throw new Error('Speech-to-text failed');
      }

      const sttData = await sttResponse.json();
      const transcribedText = sttData.text;
      setTranscription(transcribedText);

      // Step 2: Send to n8n workflow
      setStatus('Getting response from AI...');
      const workflowResponse = await fetch('http://localhost:5678/webhook/weather-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chatInput: transcribedText,
          sessionId: sessionId.current,
          language: selectedLanguage,
        }),
      });

      if (!workflowResponse.ok) {
        throw new Error('Workflow request failed');
      }

      const workflowData = await workflowResponse.json();
      const aiResponse = workflowData.output;

      // Step 3: Text-to-Speech
      setStatus('Converting response to speech...');
      const ttsUrl = `http://localhost:8000/speak?text=${encodeURIComponent(aiResponse)}&language=${selectedLanguage}`;
      
      const ttsResponse = await fetch(ttsUrl, {
        method: 'POST',
      });

      if (!ttsResponse.ok) {
        throw new Error('Text-to-speech failed');
      }

      const speechBlob = await ttsResponse.blob();
      const audioUrl = URL.createObjectURL(speechBlob);
      
      // Show response only when TTS is ready
      setResponse(aiResponse);
      
      // Add to conversation history
      setConversationHistory(prev => [...prev, {
        id: Date.now(),
        userMessage: transcribedText,
        assistantMessage: aiResponse,
        timestamp: new Date().toLocaleTimeString(),
      }]);
      
      // Play the audio
      if (audioPlayerRef.current) {
        audioPlayerRef.current.src = audioUrl;
        audioPlayerRef.current.play();
        setStatus('Playing response...');
        
        audioPlayerRef.current.onended = () => {
          setStatus('Ready to listen');
          setIsProcessing(false);
        };
      }
    } catch (error) {
      console.error('Error processing audio:', error);
      setStatus(`Error: ${error.message}`);
      setIsProcessing(false);
    }
  };

  // Toggle recording
  const handleMicrophoneClick = () => {
    if (isRecording) {
      stopRecording();
    } else if (!isProcessing) {
      startRecording();
    }
  };

  return (
    <div className="voice-assistant">
      <div className={`main-layout ${conversationHistory.length > 0 ? 'has-history' : ''}`}>
        <div className="container">
          <h1 className="title">Voice Assistant</h1>
          
          <div className="status-bar">
            <div className={`status-indicator ${isRecording ? 'recording' : isProcessing ? 'processing' : 'ready'}`}>
              <span className="status-dot"></span>
              <span className="status-text">{status}</span>
            </div>
            <div className="language-selector">
              <button
                className={`language-btn ${selectedLanguage === 'en' ? 'active' : ''}`}
                onClick={() => handleLanguageChange('en')}
                disabled={isRecording || isProcessing}
              >
                English
              </button>
              <button
                className={`language-btn ${selectedLanguage === 'ta' ? 'active' : ''}`}
                onClick={() => handleLanguageChange('ta')}
                disabled={isRecording || isProcessing}
              >
                Tamil
              </button>
            </div>
          </div>

          <div className="microphone-container">
            <button
              className={`mic-button ${isRecording ? 'recording' : ''} ${isProcessing ? 'disabled' : ''}`}
              onClick={handleMicrophoneClick}
              disabled={isProcessing}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
            >
              <svg
                className="mic-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {isRecording ? (
                  <rect x="6" y="4" width="12" height="16" rx="2" />
                ) : (
                  <>
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </>
                )}
              </svg>
            </button>
            <p className="mic-hint">
              {isRecording ? 'Click to stop' : isProcessing ? 'Processing...' : 'Click to speak'}
            </p>
          </div>

          {transcription && (
            <div className="text-box transcription-box">
              <h3>You said:</h3>
              <p>{transcription}</p>
            </div>
          )}

          {response && (
            <div className="text-box response-box">
              <h3>Assistant:</h3>
              <p>{response}</p>
            </div>
          )}

          <audio ref={audioPlayerRef} style={{ display: 'none' }} />
        </div>

        {conversationHistory.length > 0 && (
          <div className="conversation-history">
            <h3>Conversation History</h3>
            <div className="history-items">
              {conversationHistory.map((item) => (
                <div key={item.id} className="history-item">
                  <div className="history-timestamp">{item.timestamp}</div>
                  <div className="history-message user-message">
                    <strong>You:</strong> {item.userMessage}
                  </div>
                  <div className="history-message assistant-message">
                    <strong>Assistant:</strong> {item.assistantMessage}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceAssistant;
