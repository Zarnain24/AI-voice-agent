import React, { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { Room } from 'livekit-client'
import AudioProcessor from './audioProcessor'

type Turn = { speaker: 'user' | 'ai', text: string }

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

function useLiveKitVoice(url: string | null, token: string | null) {
  const [room, setRoom] = useState<Room | null>(null)
  const [connected, setConnected] = useState(false)
  const [transcript, setTranscript] = useState<Turn[]>([])
  const [isListening, setIsListening] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const audioProcessorRef = useRef<AudioProcessor | null>(null)

  useEffect(() => {
    if (!url || !token) return

    const room = new Room()
    let stopped = false

    ;(async () => {
      try {
        console.log('Connecting to LiveKit room:', url)
        await room.connect(url, token)
        console.log('Connected to room')
        setRoom(room)
        setConnected(true)

        // Initialize audio processor
        const audioProcessor = new AudioProcessor()
        await audioProcessor.initialize(
          room,
          (speaker: 'user' | 'ai', text: string) => {
            setTranscript((t) => [...t, { speaker, text }])
          },
          (audioBlob: Blob) => {
            console.log('Audio response received:', audioBlob.size, 'bytes')
          },
          (isRecording: boolean) => {
            setIsListening(isRecording)
          },
          (isProcessing: boolean) => {
            setIsProcessing(isProcessing)
          }
        )
        audioProcessorRef.current = audioProcessor

        // Handle connection state changes
        room.on('connected', () => {
          console.log('Room connected')
          setConnected(true)
        })

        room.on('disconnected', () => {
          console.log('Room disconnected')
          setConnected(false)
        })

      } catch (error) {
        console.error('Failed to connect to room:', error)
      }
    })()

    return () => {
      stopped = true
      if (audioProcessorRef.current) {
        audioProcessorRef.current.destroy()
      }
      room.disconnect()
      setConnected(false)
      setRoom(null)
    }
  }, [url, token])

  const startListening = useCallback(() => {
    if (audioProcessorRef.current && !isListening) {
      console.log('Start button clicked - beginning new recording session');
      audioProcessorRef.current.startRecording()
      // isListening will be set by the callback
    }
  }, [isListening])

  const stopListening = useCallback(() => {
    if (audioProcessorRef.current && isListening) {
      audioProcessorRef.current.stopRecording()
      // isListening will be set by the callback
    }
  }, [isListening])

  return { room, connected, transcript, isListening, isProcessing, startListening, stopListening, audioProcessorRef }
}

export default function App() {
  const [roomName, setRoomName] = useState('voice-ai-demo')
  const [identity, setIdentity] = useState(() => `user-${Math.floor(Math.random()*10000)}`)
  const [token, setToken] = useState<string | null>(null)
  const [serverUrl, setServerUrl] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])

  const start = useCallback(async () => {
    const { data: cfg } = await axios.get(`${API_BASE}/config/public`)
    const { data } = await axios.post(`${API_BASE}/token`, {
      room_name: roomName,
      identity,
    })
    setServerUrl(data.url)
    setToken(data.token)
    setRunning(true)
  }, [roomName, identity])

  const stop = useCallback(() => {
    setRunning(false)
    setToken(null)
    setServerUrl(null)
  }, [])

  const { connected, transcript, isListening, isProcessing, startListening, stopListening, audioProcessorRef } = useLiveKitVoice(serverUrl, token)

  useEffect(() => {
    setTurns(transcript)
  }, [transcript])

  return (
    <div style={{ 
      minHeight: '100vh',
      padding: '16px',
      animation: 'fadeIn 0.8s ease-out'
    }}>
      {/* Header */}
      <div style={{ 
        textAlign: 'center', 
        marginBottom: '24px',
        paddingTop: '20px'
      }}>
        <h1 style={{
          fontSize: 'clamp(28px, 5vw, 40px)',
          fontWeight: '700',
          color: 'white',
          marginBottom: '8px',
          letterSpacing: '-0.02em',
          textShadow: '0 4px 8px rgba(0, 0, 0, 0.3)'
        }}>
          AI Voice Assistant
        </h1>
        <p style={{
          color: 'rgba(255, 255, 255, 0.8)',
          fontSize: 'clamp(14px, 3vw, 18px)',
          fontWeight: '400',
          textShadow: '0 2px 4px rgba(0, 0, 0, 0.2)'
        }}>
          Start a conversation with your AI assistant
        </p>
      </div>

      {/* Main Content Container */}
      <div style={{
        width: '100%',
        maxWidth: '600px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px'
      }}>
        {/* Connection Controls */}
        {!running && (
          <div style={{
            background: 'rgba(0, 0, 0, 0.3)',
            backdropFilter: 'blur(20px)',
            borderRadius: '16px',
            padding: '20px',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
          }}>
            <button 
              onClick={start}
              style={{
                width: '100%',
                padding: '12px 20px',
                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                color: 'white',
                border: 'none',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: '500',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.4)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)'
                e.currentTarget.style.boxShadow = '0 8px 20px rgba(79, 70, 229, 0.6)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)'
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(79, 70, 229, 0.4)'
              }}
            >
              Connect & Start
            </button>
          </div>
        )}

        {/* Connection Status */}
        {running && (
          <div style={{
            textAlign: 'center',
            marginBottom: '12px'
          }}>
            {connected ? (
              <div style={{
                color: '#10b981',
                fontSize: '14px',
                fontWeight: '500',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}>
                <span>🔗</span>
                <span>Connected to room</span>
              </div>
            ) : (
              <div style={{
                color: '#f59e0b',
                fontSize: '14px',
                fontWeight: '500',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}>
                <span>⏳</span>
                <span>Connecting...</span>
              </div>
            )}
          </div>
        )}

        {/* Voice Controls - Separate Box */}
        {running && connected && (
          <div style={{ 
            padding: '12px', 
            background: isListening ? 'rgba(249, 115, 22, 0.2)' : 
                        isProcessing ? 'rgba(59, 130, 246, 0.2)' : 
                        audioProcessorRef.current?.getIsAISpeaking() ? 'rgba(147, 51, 234, 0.2)' : 
                        'rgba(34, 197, 94, 0.2)', 
            border: isListening ? '1px solid rgba(249, 115, 22, 0.3)' :
                    isProcessing ? '1px solid rgba(59, 130, 246, 0.3)' :
                    audioProcessorRef.current?.getIsAISpeaking() ? '1px solid rgba(147, 51, 234, 0.3)' :
                    '1px solid rgba(34, 197, 94, 0.3)',
            borderRadius: '12px',
            color: 'white',
            textAlign: 'center',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)',
            minHeight: '60px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center'
          }}>
            <div style={{ marginBottom: '8px', fontSize: '12px', fontWeight: '500' }}>
              {isListening ? (
                <span>🎤 <strong>Recording...</strong> Speak now!</span>
              ) : isProcessing ? (
                <span>⚡ <strong>Processing...</strong> AI is thinking</span>
              ) : audioProcessorRef.current?.getIsAISpeaking() ? (
                <span>🤖 <strong>AI Speaking...</strong> 
                  <span style={{marginLeft: '6px', animation: 'pulse 1.5s infinite'}}>●●●</span>
                </span>
              ) : (
                <span>🎤 <strong>Ready to chat</strong></span>
              )}
            </div>
            
            {/* Recording indicator */}
            {isListening && (
              <div style={{
                width: '8px', 
                height: '8px', 
                borderRadius: '50%', 
                backgroundColor: '#ffffff',
                margin: '0 auto 6px',
                animation: 'pulse 1s infinite'
              }} />
            )}
            
            {/* Voice control buttons */}
            <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
              {isListening ? (
                <button 
                  onClick={stopListening}
                  style={{ 
                    padding: '6px 12px', 
                    borderRadius: '6px', 
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    background: 'rgba(255, 255, 255, 0.1)',
                    color: 'white',
                    cursor: 'pointer',
                    fontSize: '11px',
                    fontWeight: '500',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)'
                    e.currentTarget.style.transform = 'translateY(-1px)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)'
                    e.currentTarget.style.transform = 'translateY(0)'
                  }}
                >
                  Stop
                </button>
              ) : !isProcessing && !audioProcessorRef.current?.getIsAISpeaking() ? (
                <button 
                  onClick={startListening}
                  style={{ 
                    padding: '6px 12px', 
                    borderRadius: '6px', 
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    background: 'rgba(255, 255, 255, 0.1)',
                    color: 'white',
                    cursor: 'pointer',
                    fontSize: '11px',
                    fontWeight: '500',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)'
                    e.currentTarget.style.transform = 'translateY(-1px)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)'
                    e.currentTarget.style.transform = 'translateY(0)'
                  }}
                >
                  Start
                </button>
              ) : null}
            </div>
          </div>
        )}

        {/* Disconnect Button - Below Voice Controls */}
        {running && connected && (
          <div style={{
            background: 'rgba(0, 0, 0, 0.3)',
            backdropFilter: 'blur(20px)',
            borderRadius: '12px',
            padding: '12px',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)'
          }}>
            <button 
              onClick={stop}
              style={{
                width: '100%',
                padding: '10px 16px',
                background: 'linear-gradient(135deg, #dc2626, #b91c1c)',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '500',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 2px 8px rgba(220, 38, 38, 0.4)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)'
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(220, 38, 38, 0.6)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)'
                e.currentTarget.style.boxShadow = '0 2px 8px rgba(220, 38, 38, 0.4)'
              }}
            >
              Disconnect
            </button>
          </div>
        )}

        {/* Conversation */}
        <div style={{ 
          background: 'rgba(0, 0, 0, 0.3)',
          backdropFilter: 'blur(20px)',
          borderRadius: '16px',
          padding: '16px',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
          height: '400px',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <div style={{
            fontSize: '14px',
            fontWeight: '600',
            color: 'white',
            marginBottom: '12px',
            textAlign: 'center'
          }}>
            Conversation
          </div>
          <div style={{ 
            flex: 1,
            overflowY: 'auto',
            display: 'flex', 
            flexDirection: 'column', 
            gap: '10px',
            paddingRight: '6px'
          }}>
            {turns.map((t, i) => (
              <div key={i} style={{ 
                alignSelf: t.speaker === 'user' ? 'flex-end' : 'flex-start', 
                background: t.speaker === 'user' ? 'linear-gradient(135deg, #4f46e5, #7c3aed)' : 'rgba(255, 255, 255, 0.08)',
                border: t.speaker === 'user' ? 'none' : '1px solid rgba(255, 255, 255, 0.1)',
                color: 'white',
                padding: '10px 14px', 
                borderRadius: '12px', 
                maxWidth: '85%',
                boxShadow: t.speaker === 'user' ? '0 3px 8px rgba(79, 70, 229, 0.3)' : '0 2px 6px rgba(0, 0, 0, 0.2)',
                animation: 'fadeIn 0.3s ease-out',
                backdropFilter: 'blur(10px)'
              }}>
                <div style={{ fontSize: '10px', opacity: 0.7, marginBottom: '3px', fontWeight: '500' }}>
                  {t.speaker === 'user' ? 'You' : 'AI Assistant'}
                </div>
                <div style={{ fontSize: '13px', lineHeight: '1.4' }}>{t.text}</div>
              </div>
            ))}
            {turns.length === 0 && !isListening && (
              <div style={{ 
                textAlign: 'center', 
                color: 'rgba(255, 255, 255, 0.5)', 
                fontStyle: 'italic',
                padding: '50px 20px',
                fontSize: '13px'
              }}>
                {running && connected ? 'Click "Start" to begin talking' : 'Connect to start chatting with your AI assistant'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}


