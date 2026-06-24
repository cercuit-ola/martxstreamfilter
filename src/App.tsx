import { useEffect, useMemo, useRef, useState } from 'react'
import { createDecartClient, models, type RealTimeClient } from '@decartai/sdk'
import './App.css'

type Preset = {
  id: string
  name: string
  prompt: string
  accent: string
}

const PRESETS: Preset[] = [
  { id: 'anime', name: 'Anime Glow', prompt: 'Turn the face into a bright anime-style character with vivid eyes and polished stylized lighting.', accent: '#ff7a1a' },
  { id: 'cyber', name: 'Cyber Skin', prompt: 'Apply a futuristic cyberpunk look with neon orange glow and sharp sci-fi highlights.', accent: '#ff4d00' },
  { id: 'realistic', name: 'Realistic Skin', prompt: 'Create a realistic human look with clean skin texture, natural lighting, and subtle cinematic refinement.', accent: '#ffb347' },
  { id: 'fantasy', name: 'Fantasy', prompt: 'Transform the person into a fantasy character with luminous eyes, elegant detail, and ethereal lighting.', accent: '#ff5f7d' },
  { id: 'fashion', name: 'Fashion Look', prompt: 'Give the face a polished fashion-forward style with refined glamour and editorial lighting.', accent: '#ffa84d' },
]

function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [apiKey, setApiKey] = useState('dct_beautyskinnn_aRWtXSizYCODJeRPNDITmaIkLgzJDWciCKloSSSluVtIcJOBdPcjcDWPacitpyUx')
  const [selectedPreset, setSelectedPreset] = useState(PRESETS[0].id)
  const [status, setStatus] = useState('Camera ready. Choose a preset to start the live transformation.')
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState('')
  const [referenceName, setReferenceName] = useState('')
  const [referencePreview, setReferencePreview] = useState<string | null>(null)
  const decartClientRef = useRef<RealTimeClient | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const activePreset = useMemo(() => PRESETS.find((preset) => preset.id === selectedPreset) ?? PRESETS[0], [selectedPreset])

  useEffect(() => {
    let cancelled = false

    async function initCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
        if (cancelled) return
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        setIsStreaming(true)
        setStatus('Camera live. Your MartX Stream preview is ready.')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Camera access failed')
      }
    }

    void initCamera()

    return () => {
      cancelled = true
      decartClientRef.current?.disconnect()
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function applyPreset(presetId: string) {
    const preset = PRESETS.find((item) => item.id === presetId)
    if (!preset) return

    setSelectedPreset(preset.id)
    setStatus(`Applying ${preset.name}…`)

    if (!apiKey) {
      setError('Paste your Decart API key to enable the live preset.')
      return
    }

    try {
      const model = models.realtime('lucy-2.1')
      const stream = streamRef.current ?? await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }

      decartClientRef.current?.disconnect()
      const client = createDecartClient({ apiKey })
      const realtimeClient = await client.realtime.connect(stream, {
        model,
        mirror: 'auto',
        onRemoteStream: (remoteStream) => {
          if (videoRef.current) {
            videoRef.current.srcObject = remoteStream
          }
        },
        initialState: {
          prompt: { text: referencePreview ? `${preset.prompt} Use the uploaded reference image as the human appearance basis.` : preset.prompt, enhance: true },
          image: referencePreview ? await (await fetch(referencePreview)).blob() : undefined,
        },
      })

      decartClientRef.current = realtimeClient
      setStatus(`${preset.name} is live on MartX Stream.`)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decart connection failed')
    }
  }

  function handleReferenceUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return

    const objectUrl = URL.createObjectURL(file)
    setReferencePreview(objectUrl)
    setReferenceName(file.name)
    setStatus('Reference image uploaded. It will be used as the human appearance basis for Decart presets.')
  }

  return (
    <main className="app-shell">
      <section className="hero-card">
        <div className="hero-copy">
          <p className="eyebrow">MartX Stream • lightweight demo</p>
          <h1>Turn your camera into a live AI skin stream.</h1>
          <p className="subtext">
            A minimalist Delulu-style experience for creators: open camera, pick a preset, and transform the feed for OBS or a browser source.
          </p>

          <div className="pill-row">
            <span className="pill">Realtime preview</span>
            <span className="pill">Decart presets</span>
            <span className="pill">OBS ready</span>
          </div>

          <div className="panel">
            <label className="field-label" htmlFor="api-key">Decart API key</label>
            <input id="api-key" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Paste your Decart key" />
          </div>

          <div className="panel">
            <div className="panel-title-row">
              <h2>Reference image</h2>
              <span className="status-pill">{referenceName || 'No file'}</span>
            </div>
            <label className="upload-row">
              <span>Upload a human or AI-model image</span>
              <input type="file" accept="image/*" onChange={handleReferenceUpload} />
            </label>
            {referencePreview ? <img src={referencePreview} alt="Reference preview" className="reference-preview" /> : null}
          </div>

          <div className="panel">
            <div className="panel-title-row">
              <h2>Prebuilt skins</h2>
              <span className="status-pill">{isStreaming ? 'Live' : 'Standby'}</span>
            </div>
            <div className="preset-grid">
              {PRESETS.map((preset) => (
                <button key={preset.id} type="button" className={`preset-card ${selectedPreset === preset.id ? 'active' : ''}`} onClick={() => { void applyPreset(preset.id) }}>
                  <span className="preset-dot" style={{ backgroundColor: preset.accent }} />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="preview-card">
          <div className="preview-header">
            <div>
              <p className="eyebrow">Live stage</p>
              <h2>{activePreset.name}</h2>
            </div>
            <span className="status-pill">{status}</span>
          </div>
          <div className="video-frame">
            <video ref={videoRef} autoPlay muted playsInline className="video-feed" />
          </div>
          {error ? <p className="error">{error}</p> : null}
        </div>
      </section>
    </main>
  )
}

export default App
