import { useState, useEffect } from 'react'
import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools/pure'
import { Relay } from 'nostr-tools/relay'
import { nip19 } from 'nostr-tools'
import { bytesToHex, hexToBytes } from 'nostr-tools/utils'
import './App.css'

const RELAY_URL = 'wss://relay.damus.io'
const STORAGE_KEY = 'ciphernews:keypair'

function App() {
  const [keypair, setKeypair] = useState(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [eventId, setEventId] = useState('')
  const [status, setStatus] = useState('')
  const [publishing, setPublishing] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        setKeypair(parsed)
      } catch (e) {
        console.error('Failed to load keypair', e)
      }
    }
  }, [])

  function handleGenerateKeys() {
    const sk = generateSecretKey()
    const pk = getPublicKey(sk)
    const skHex = bytesToHex(sk)
    const npub = nip19.npubEncode(pk)
    const nsec = nip19.nsecEncode(sk)
    const kp = { skHex, pk, npub, nsec }
    setKeypair(kp)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kp))
    setStatus('Keypair generated and saved.')
  }

  async function handlePublish() {
    if (!keypair) {
      setStatus('Generate a keypair first.')
      return
    }
    if (!title.trim() || !body.trim()) {
      setStatus('Title and body are required.')
      return
    }

    setPublishing(true)
    setStatus('Connecting to relay...')
    setEventId('')

    try {
      const sk = hexToBytes(keypair.skHex)
      const identifier = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || String(Date.now())

      const eventTemplate = {
        kind: 30023,
        created_at: Math.floor(Date.now() / 1000),
        tags: [
          ['d', identifier],
          ['title', title],
          ['published_at', String(Math.floor(Date.now() / 1000))],
        ],
        content: body,
      }

      const signed = finalizeEvent(eventTemplate, sk)

      const relay = await Relay.connect(RELAY_URL)
      setStatus('Publishing...')
      await relay.publish(signed)
      relay.close()

      setEventId(signed.id)
      setStatus('Published successfully.')
    } catch (err) {
      console.error(err)
      setStatus('Error: ' + (err?.message || String(err)))
    } finally {
      setPublishing(false)
    }
  }

  return (
    <section id="center" style={{ maxWidth: 720, margin: '0 auto', padding: 24 }}>
      <h1>CipherNews</h1>
      <p>Publish a NIP-23 long-form article to {RELAY_URL}</p>

      <div style={{ marginTop: 24 }}>
        <h2>1. Keypair</h2>
        <button type="button" onClick={handleGenerateKeys}>
          {keypair ? 'Regenerate Keypair' : 'Generate Keypair'}
        </button>
        {keypair && (
          <div style={{ marginTop: 12, wordBreak: 'break-all', fontSize: 12 }}>
            <div><strong>npub:</strong> {keypair.npub}</div>
            <div style={{ marginTop: 6 }}>
              <strong>nsec:</strong> {keypair.nsec}
            </div>
          </div>
        )}
      </div>

      <div style={{ marginTop: 24 }}>
        <h2>2. Article</h2>
        <input
          type="text"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{ width: '100%', padding: 8, fontSize: 16, boxSizing: 'border-box' }}
        />
        <textarea
          placeholder="Write your article (Markdown supported per NIP-23)"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={12}
          style={{
            width: '100%',
            marginTop: 8,
            padding: 8,
            fontSize: 14,
            fontFamily: 'inherit',
            boxSizing: 'border-box',
          }}
        />
      </div>

      <div style={{ marginTop: 16 }}>
        <button type="button" onClick={handlePublish} disabled={publishing || !keypair}>
          {publishing ? 'Publishing...' : 'Publish'}
        </button>
      </div>

      {status && (
        <p style={{ marginTop: 16 }}>
          <strong>Status:</strong> {status}
        </p>
      )}

      {eventId && (
        <div style={{ marginTop: 12, wordBreak: 'break-all', fontSize: 13 }}>
          <strong>Event ID:</strong> {eventId}
        </div>
      )}
    </section>
  )
}

export default App
