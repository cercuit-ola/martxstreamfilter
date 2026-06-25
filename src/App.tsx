import { useEffect, useMemo, useRef, useState } from 'react'
import { createDecartClient, models, type RealTimeClient } from '@decartai/sdk'
import './App.css'

type Preset = {
  id: string
  name: string
  prompt: string
  accent: string
}

type ModelOption = {
  id: string
  label: string
  description: string
  modelName: 'lucy-2.1' | 'lucy-vton-2' | 'lucy-restyle-2' | 'lucy-latest' | 'lucy-vton-latest'
  promptHint: string
}

const RECORDING_SECONDS = 8

const PRESETS: Preset[] = [
  {
    id: 'blonde-beauty',
    name: 'Blonde Beauty',
    prompt: 'Transform the face into a beautiful fair blonde lady with soft porcelain skin, luminous eyes, delicate makeup, elegant cheekbones, and a polished high-end beauty finish.',
    accent: '#ffd6a5',
  },
  { id: 'anime', name: 'Anime Glow', prompt: 'Turn the face into a polished anime-style beauty character with vivid eyes, clean facial structure, and stylized lighting.', accent: '#ff7a1a' },
  { id: 'cyber', name: 'Cyber Skin', prompt: 'Apply a futuristic cyberpunk skin with neon glow, crisp detail, and sharp sci-fi highlights that feel premium and cinematic.', accent: '#ff4d00' },
  { id: 'realistic', name: 'Realistic Skin', prompt: 'Create a photorealistic human face with soft skin texture, natural lighting, and subtle cinematic refinement.', accent: '#ffb347' },
  { id: 'fantasy', name: 'Fantasy', prompt: 'Transform the person into a fantasy beauty character with luminous eyes, elegant detail, and ethereal lighting.', accent: '#ff5f7d' },
  { id: 'fashion', name: 'Fashion Look', prompt: 'Give the face a polished fashion-forward style with refined glamour, editorial lighting, and premium beauty detail.', accent: '#ffa84d' },
]

const MODEL_OPTIONS: ModelOption[] = [
  { id: 'lucy-2.1', label: 'Lucy 2.1', description: 'Balanced realism', modelName: 'lucy-2.1', promptHint: 'Keep the skin smooth, natural, and photorealistic.' },
  { id: 'lucy-vton-2', label: 'Lucy VTON 2', description: 'Beauty / fashion', modelName: 'lucy-vton-2', promptHint: 'Make the skin polished, glamorous, and high-end beauty focused.' },
  { id: 'lucy-restyle-2', label: 'Lucy Restyle 2', description: 'Cinematic / Kling-inspired', modelName: 'lucy-restyle-2', promptHint: 'Create a cinematic, high-detail skin transformation with dramatic lighting and rich texture.' },
]

function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [selectedPreset, setSelectedPreset] = useState(PRESETS[0].id)
  const [selectedModelId, setSelectedModelId] = useState(MODEL_OPTIONS[0].id)
  const [status, setStatus] = useState('Camera ready. Press the beauty preset to start the Lucy live transformation.')
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState('')
  const [referenceName, setReferenceName] = useState('')
  const [referencePreview, setReferencePreview] = useState<string | null>(null)
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null)
  const [downloadName, setDownloadName] = useState('')
  const decartClientRef = useRef<RealTimeClient | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordingTimerRef = useRef<number | null>(null)
  const downloadUrlRef = useRef<string | null>(null)

  const activePreset = useMemo(() => PRESETS.find((preset) => preset.id === selectedPreset) ?? PRESETS[0], [selectedPreset])
  const activeModel = useMemo(() => MODEL_OPTIONS.find((option) => option.id === selectedModelId) ?? MODEL_OPTIONS[0], [selectedModelId])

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
        setStatus('Camera live. Your webcam is ready for the Lucy beauty preset.')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Camera access failed')
      }
    }

    void initCamera()

    return () => {
      cancelled = true
      if (recordingTimerRef.current) {
        window.clearTimeout(recordingTimerRef.current)
      }
      mediaRecorderRef.current?.stop()
      decartClientRef.current?.disconnect()
      streamRef.current?.getTracks().forEach((track) => track.stop())
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current)
      }
    }
  }, [])

  function startRecording(remoteStream: MediaStream) {
    mediaRecorderRef.current?.stop()
    if (recordingTimerRef.current) {
      window.clearTimeout(recordingTimerRef.current)
    }

    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current)
    }
    downloadUrlRef.current = null
    setDownloadUrl(null)
    setDownloadName('')

    if (typeof MediaRecorder === 'undefined' || !remoteStream.getTracks().length) {
      return
    }

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : undefined

    const recorder = new MediaRecorder(remoteStream, mimeType ? { mimeType } : undefined)
    const chunks: BlobPart[] = []

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data)
      }
    }

    recorder.onstop = () => {
      const clipBlob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' })
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current)
      }
      const clipUrl = URL.createObjectURL(clipBlob)
      downloadUrlRef.current = clipUrl
      setDownloadUrl(clipUrl)
      setDownloadName(`martx-lucy-${Date.now()}.webm`)
      setStatus(`Beauty clip ready. Download your ${RECORDING_SECONDS}-second Lucy face video.`)
    }

    recorder.start()
    mediaRecorderRef.current = recorder
    setStatus(`Recording your ${RECORDING_SECONDS}-second beauty clip…`)
    recordingTimerRef.current = window.setTimeout(() => {
      if (recorder.state !== 'inactive') {
        recorder.stop()
      }
    }, RECORDING_SECONDS * 1000)
  }

  async function applyPreset(presetId: string) {
    const preset = PRESETS.find((item) => item.id === presetId)
    const selectedModel = MODEL_OPTIONS.find((option) => option.id === selectedModelId) ?? MODEL_OPTIONS[0]
    if (!preset || !selectedModel) return

    setSelectedPreset(preset.id)
    setStatus(`Applying ${preset.name} with ${selectedModel.label}…`)

    if (!apiKey) {
      setError('Paste your Decart API key to enable the live beauty preset.')
      return
    }

    try {
      const model = models.realtime(selectedModel.modelName)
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
          startRecording(remoteStream)
        },
        initialState: {
          prompt: {
            text: referencePreview
              ? `${preset.prompt} ${selectedModel.promptHint} Use the uploaded reference image as the human appearance basis and keep the result recognizable, polished, and high fidelity.`
              : `${preset.prompt} ${selectedModel.promptHint}`,
            enhance: true,
          },
          image: referencePreview ? await (await fetch(referencePreview)).blob() : undefined,
        },
      })

      decartClientRef.current = realtimeClient
      setStatus(`${preset.name} is live on your webcam using ${selectedModel.label}. Your ${RECORDING_SECONDS}-second clip will be ready shortly.`)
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
    setStatus('Reference image uploaded. It will shape the Lucy beauty result.')
  }

  return (
    <main className="app-shell">
      <section className="hero-card">
        <div className="hero-copy">
          <p className="eyebrow">MartX Stream • Lucy beauty mode</p>
          <h1>Turn your webcam into a beautiful fair-blonde Lucy face stream.</h1>
          <p className="subtext">
            Your camera feed is transformed into a polished beauty look with Decart Lucy, then recorded for {RECORDING_SECONDS} seconds so you can download it instantly.
          </p>

          <div className="pill-row">
            <span className="pill">Realtime preview</span>
            <span className="pill">Lucy beauty</span>
            <span className="pill">Downloadable clip</span>
          </div>

          <div className="panel">
            <label className="field-label" htmlFor="api-key">Decart API key</label>
            <input id="api-key" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Paste your Decart key" />
          </div>

          <div className="panel">
            <div className="panel-title-row">
              <h2>Realtime model</h2>
              <span className="status-pill">{activeModel.label}</span>
            </div>
            <div className="model-grid">
              {MODEL_OPTIONS.map((option) => (
                <button key={option.id} type="button" className={`model-card ${selectedModelId === option.id ? 'active' : ''}`} onClick={() => setSelectedModelId(option.id)}>
                  <strong>{option.label}</strong>
                  <span>{option.description}</span>
                </button>
              ))}
            </div>
            <p className="helper-text">Lucy 2.1 is the best fit for the soft, fair-blonde beauty look you described. The restyle model is useful if you want a more cinematic finish.</p>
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
              <h2>Beauty presets</h2>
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
          {downloadUrl ? (
            <a className="download-link" href={downloadUrl} download={downloadName}>
              Download {RECORDING_SECONDS}-second clip
            </a>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
        </div>
      </section>
    </main>
  )
}

export default App
