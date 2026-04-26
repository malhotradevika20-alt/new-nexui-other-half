import { NextRequest, NextResponse } from 'next/server'

const API_KEY = process.env.VOICE_API_KEY || '801d8df2-de1e-427e-a264-2e0d9a879ac8'

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const audioFile = formData.get('audio') as File

    if (!audioFile) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 })
    }

    const audioBuffer = await audioFile.arrayBuffer()

    // Try Deepgram Nova-2 API
    const dgResponse = await fetch(
      'https://api.deepgram.com/v1/listen?model=nova-2&language=en&punctuate=true&smart_format=true',
      {
        method: 'POST',
        headers: {
          'Authorization': `Token ${API_KEY}`,
          'Content-Type': audioFile.type || 'audio/webm',
        },
        body: audioBuffer,
      }
    )

    if (dgResponse.ok) {
      const data = await dgResponse.json()
      const transcript =
        data.results?.channels?.[0]?.alternatives?.[0]?.transcript || ''
      return NextResponse.json({ transcript, source: 'deepgram' })
    }

    // Fallback: Try AssemblyAI realtime
    const uploadRes = await fetch('https://api.assemblyai.com/v2/upload', {
      method: 'POST',
      headers: { 'Authorization': API_KEY },
      body: audioBuffer,
    })

    if (uploadRes.ok) {
      const { upload_url } = await uploadRes.json()

      const transcriptRes = await fetch('https://api.assemblyai.com/v2/transcript', {
        method: 'POST',
        headers: {
          'Authorization': API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ audio_url: upload_url }),
      })

      if (transcriptRes.ok) {
        const { id } = await transcriptRes.json()

        // Poll for completion (max 30s)
        for (let i = 0; i < 30; i++) {
          await new Promise(r => setTimeout(r, 1000))
          const pollRes = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
            headers: { 'Authorization': API_KEY },
          })
          const pollData = await pollRes.json()

          if (pollData.status === 'completed') {
            return NextResponse.json({ transcript: pollData.text, source: 'assemblyai' })
          }
          if (pollData.status === 'error') break
        }
      }
    }

    console.warn('Transcription failed: All services exhausted or returned error.')
    return NextResponse.json(
      { error: 'Transcription service unavailable. Please check your API key.', transcript: '' },
      { status: 200 } // Return 200 with error data to avoid triggering dev overlay
    )
  } catch (err) {
    console.error('Internal transcription error:', err)
    return NextResponse.json(
      { error: 'Internal server error during transcription.', transcript: '' },
      { status: 200 }
    )
  }
}
