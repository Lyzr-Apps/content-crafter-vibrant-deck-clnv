'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  FiCopy,
  FiCheck,
  FiRefreshCw,
  FiDownload,
  FiTrash2,
  FiImage,
  FiSend,
  FiClock,
  FiChevronRight,
  FiX,
  FiEdit3,
} from 'react-icons/fi'
import { FaLinkedin } from 'react-icons/fa'

// --- Agent IDs ---
const POST_WRITER_ID = '6997cf6db750be5d2dde15ea'
const IMAGE_CREATOR_ID = '6997cf6eea437a36da81633a'

// --- TypeScript Interfaces ---
interface PostResponse {
  post_content?: string
  hook?: string
  hashtags?: string
  character_count?: number
  tone_used?: string
  engagement_tip?: string
}

interface ImageResponse {
  image_description?: string
  visual_style?: string
  color_palette?: string
  recommended_alt_text?: string
  imageUrl?: string
}

interface HistoryItem {
  id: string
  topic: string
  tone: string
  length: string
  post: PostResponse | null
  image: ImageResponse | null
  imageUrl: string
  timestamp: number
}

// --- Constants ---
const TONES = ['Professional', 'Conversational', 'Inspirational', 'Bold'] as const
const LENGTHS = ['Short', 'Medium', 'Long'] as const
const HISTORY_KEY = 'linkedin_post_history'
const MAX_HISTORY = 20

// --- Sample Data ---
const SAMPLE_POST: PostResponse = {
  post_content: "Every great career starts with a single decision: the decision to stop waiting for permission.\n\nI spent years thinking I needed the perfect resume, the right connections, or some magical moment of readiness. But here's what actually changed everything:\n\nI started before I was ready.\n\n3 things I learned from taking the leap:\n\n1. Imperfect action beats perfect planning every time\n2. Your network grows when you show up consistently\n3. Failure is just data in disguise\n\nThe best time to start was yesterday. The next best time is right now.\n\nWhat's one thing you've been putting off that you could start today?",
  hook: "Every great career starts with a single decision: the decision to stop waiting for permission.",
  hashtags: "#CareerGrowth #Leadership #ProfessionalDevelopment #TakeAction #LinkedInCommunity",
  character_count: 612,
  tone_used: "Inspirational",
  engagement_tip: "End with a question to encourage comments. Posts with questions get 50% more engagement on LinkedIn."
}

const SAMPLE_IMAGE: ImageResponse = {
  image_description: "A minimalist illustration showing a person standing at the edge of a cliff, looking toward a bright horizon with warm sunrise colors. Abstract geometric shapes represent stepping stones floating in the air ahead.",
  visual_style: "Modern minimalist with warm gradients",
  color_palette: "Warm sunrise tones: coral, amber, soft gold against a deep navy background",
  recommended_alt_text: "Illustration of a person at a cliff edge looking toward a bright horizon with floating stepping stones, representing taking a leap of faith in career growth",
  imageUrl: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&h=600&fit=crop"
}

// --- Markdown Renderer ---
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- History Sidebar ---
function HistorySidebar({
  history,
  onSelect,
  onClear,
  isOpen,
  onToggle,
}: {
  history: HistoryItem[]
  onSelect: (item: HistoryItem) => void
  onClear: () => void
  isOpen: boolean
  onToggle: () => void
}) {
  return (
    <>
      {/* Mobile toggle */}
      <button
        onClick={onToggle}
        className="fixed top-4 left-4 z-50 md:hidden bg-card border border-border p-2 text-foreground"
        aria-label={isOpen ? 'Close sidebar' : 'Open sidebar'}
      >
        {isOpen ? <FiX size={18} /> : <FiChevronRight size={18} />}
      </button>

      {/* Sidebar */}
      <aside
        className={`fixed md:relative z-40 top-0 left-0 h-full w-72 bg-card border-r border-border flex flex-col transition-transform duration-200 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* Header */}
        <div className="p-5 border-b border-border">
          <div className="flex items-center justify-between">
            <h2 className="font-serif font-bold text-sm tracking-tight uppercase text-muted-foreground">
              History
            </h2>
            <button
              onClick={onToggle}
              className="md:hidden text-muted-foreground hover:text-foreground"
              aria-label="Close sidebar"
            >
              <FiX size={16} />
            </button>
          </div>
        </div>

        {/* History List */}
        <ScrollArea className="flex-1">
          <div className="p-3 space-y-1">
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground px-2 py-8 text-center leading-relaxed">
                No posts generated yet. Your history will appear here.
              </p>
            ) : (
              history.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onSelect(item)}
                  className="w-full text-left p-3 hover:bg-secondary transition-colors border border-transparent hover:border-border group"
                >
                  <div className="flex items-start gap-2">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="w-10 h-10 object-cover flex-shrink-0 border border-border"
                      />
                    ) : (
                      <div className="w-10 h-10 bg-muted flex items-center justify-center flex-shrink-0 border border-border">
                        <FaLinkedin size={14} className="text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-sans text-foreground truncate leading-relaxed">
                        {item.topic?.slice(0, 80) || 'Untitled'}
                      </p>
                      <div className="flex items-center gap-1 mt-1">
                        <FiClock size={10} className="text-muted-foreground" />
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(item.timestamp).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </ScrollArea>

        {/* Clear */}
        {history.length > 0 && (
          <div className="p-3 border-t border-border">
            <Button
              variant="ghost"
              size="sm"
              onClick={onClear}
              className="w-full text-xs text-muted-foreground hover:text-destructive"
            >
              <FiTrash2 size={12} className="mr-1" />
              Clear History
            </Button>
          </div>
        )}
      </aside>

      {/* Overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/20 z-30 md:hidden"
          onClick={onToggle}
        />
      )}
    </>
  )
}

// --- Post Loading Skeleton ---
function PostSkeleton() {
  return (
    <Card className="border border-border">
      <CardContent className="p-6 space-y-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
        <div className="pt-2">
          <Skeleton className="h-3 w-1/3" />
        </div>
        <div className="flex gap-2 pt-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-14" />
        </div>
      </CardContent>
    </Card>
  )
}

// --- Image Loading Skeleton ---
function ImageSkeleton() {
  return (
    <Card className="border border-border">
      <CardContent className="p-6 space-y-4">
        <Skeleton className="w-full aspect-[4/3]" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
      </CardContent>
    </Card>
  )
}

// --- Agent Info Card ---
function AgentInfoCard({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    {
      id: POST_WRITER_ID,
      name: 'Post Writer Agent',
      purpose: 'Generates LinkedIn post copy with hooks, hashtags, and engagement tips',
    },
    {
      id: IMAGE_CREATOR_ID,
      name: 'Image Creator Agent',
      purpose: 'Creates professional images to complement post content',
    },
  ]

  return (
    <Card className="border border-border mt-8">
      <CardContent className="p-4">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-3">
          Powered by
        </p>
        <div className="space-y-2">
          {agents.map((agent) => (
            <div
              key={agent.id}
              className="flex items-center gap-2 text-xs font-sans"
            >
              <div
                className={`w-1.5 h-1.5 flex-shrink-0 ${activeAgentId === agent.id ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30'}`}
              />
              <span className={`font-medium ${activeAgentId === agent.id ? 'text-foreground' : 'text-muted-foreground'}`}>
                {agent.name}
              </span>
              <span className="text-muted-foreground/60 hidden sm:inline">
                -- {agent.purpose}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// --- Main Page ---
export default function Page() {
  // --- State ---
  const [topic, setTopic] = useState('')
  const [tone, setTone] = useState<string>('Professional')
  const [length, setLength] = useState<string>('Medium')
  const [generatedPost, setGeneratedPost] = useState<PostResponse | null>(null)
  const [editableContent, setEditableContent] = useState('')
  const [generatedImage, setGeneratedImage] = useState<ImageResponse | null>(null)
  const [isGeneratingPost, setIsGeneratingPost] = useState(false)
  const [isGeneratingImage, setIsGeneratingImage] = useState(false)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [copySuccess, setCopySuccess] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showSampleData, setShowSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [postError, setPostError] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)

  const postOutputRef = useRef<HTMLDivElement>(null)
  const imageOutputRef = useRef<HTMLDivElement>(null)

  // --- Load history from localStorage ---
  useEffect(() => {
    try {
      const stored = localStorage.getItem(HISTORY_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setHistory(parsed)
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // --- Save history to localStorage ---
  const saveHistory = useCallback((items: HistoryItem[]) => {
    const trimmed = items.slice(0, MAX_HISTORY)
    setHistory(trimmed)
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed))
    } catch {
      // ignore
    }
  }, [])

  // --- Handle sample data toggle ---
  useEffect(() => {
    if (showSampleData) {
      setTopic('Taking the leap in your career - why starting before you are ready is the best strategy')
      setTone('Inspirational')
      setLength('Medium')
      setGeneratedPost(SAMPLE_POST)
      setEditableContent(SAMPLE_POST.post_content || '')
      setGeneratedImage(SAMPLE_IMAGE)
      setPostError(null)
      setImageError(null)
    } else {
      setTopic('')
      setTone('Professional')
      setLength('Medium')
      setGeneratedPost(null)
      setEditableContent('')
      setGeneratedImage(null)
      setPostError(null)
      setImageError(null)
    }
  }, [showSampleData])

  // --- Generate Post ---
  const handleGeneratePost = useCallback(async () => {
    if (!topic.trim()) return
    setIsGeneratingPost(true)
    setPostError(null)
    setGeneratedPost(null)
    setEditableContent('')
    setGeneratedImage(null)
    setImageError(null)
    setActiveAgentId(POST_WRITER_ID)

    try {
      const message = `Topic: ${topic.trim()}\nTone: ${tone}\nLength: ${length}`
      const result = await callAIAgent(message, POST_WRITER_ID)

      if (result.success) {
        const data = result?.response?.result as PostResponse
        setGeneratedPost(data ?? null)
        setEditableContent(data?.post_content ?? '')

        // Save to history
        const newItem: HistoryItem = {
          id: String(Date.now()),
          topic: topic.trim(),
          tone,
          length,
          post: data ?? null,
          image: null,
          imageUrl: '',
          timestamp: Date.now(),
        }
        saveHistory([newItem, ...history])

        // Scroll to output
        setTimeout(() => {
          postOutputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 100)
      } else {
        setPostError(result?.error ?? 'Failed to generate post. Please try again.')
      }
    } catch {
      setPostError('An unexpected error occurred. Please try again.')
    }

    setActiveAgentId(null)
    setIsGeneratingPost(false)
  }, [topic, tone, length, history, saveHistory])

  // --- Generate Image ---
  const handleGenerateImage = useCallback(async () => {
    if (!editableContent.trim()) return
    setIsGeneratingImage(true)
    setImageError(null)
    setGeneratedImage(null)
    setActiveAgentId(IMAGE_CREATOR_ID)

    try {
      const message = `Generate a professional LinkedIn post image for this post:\n\n${editableContent}`
      const result = await callAIAgent(message, IMAGE_CREATOR_ID)

      if (result.success) {
        const imageData = result?.response?.result as ImageResponse
        let imageUrl = ''
        if (
          result?.module_outputs?.artifact_files &&
          Array.isArray(result.module_outputs.artifact_files) &&
          result.module_outputs.artifact_files.length > 0
        ) {
          imageUrl = result.module_outputs.artifact_files[0]?.file_url ?? ''
        }

        const imageResult = { ...(imageData ?? {}), imageUrl }
        setGeneratedImage(imageResult)

        // Update history with image
        const updatedHistory = [...history]
        if (updatedHistory.length > 0) {
          updatedHistory[0] = {
            ...updatedHistory[0],
            image: imageData ?? null,
            imageUrl,
          }
          saveHistory(updatedHistory)
        }

        // Scroll to image output
        setTimeout(() => {
          imageOutputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 100)
      } else {
        setImageError(result?.error ?? 'Failed to generate image. Please try again.')
      }
    } catch {
      setImageError('An unexpected error occurred. Please try again.')
    }

    setActiveAgentId(null)
    setIsGeneratingImage(false)
  }, [editableContent, history, saveHistory])

  // --- Copy to clipboard ---
  const handleCopy = useCallback(async (text: string) => {
    const success = await copyToClipboard(text)
    if (success) {
      setCopySuccess(true)
      setTimeout(() => setCopySuccess(false), 2000)
    }
  }, [])

  // --- Load from history ---
  const handleSelectHistory = useCallback((item: HistoryItem) => {
    setTopic(item.topic)
    setTone(item.tone)
    setLength(item.length)
    setGeneratedPost(item.post)
    setEditableContent(item.post?.post_content ?? '')
    setGeneratedImage(item.image ? { ...item.image, imageUrl: item.imageUrl } : null)
    setPostError(null)
    setImageError(null)
    setSidebarOpen(false)
    setShowSampleData(false)
  }, [])

  // --- Clear history ---
  const handleClearHistory = useCallback(() => {
    saveHistory([])
  }, [saveHistory])

  // --- Character count ---
  const charCount = editableContent.length

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground font-sans" style={{ letterSpacing: '-0.02em', lineHeight: '1.7' }}>
        <div className="flex h-screen overflow-hidden">
          {/* Sidebar */}
          <HistorySidebar
            history={history}
            onSelect={handleSelectHistory}
            onClear={handleClearHistory}
            isOpen={sidebarOpen}
            onToggle={() => setSidebarOpen((p) => !p)}
          />

          {/* Main Content */}
          <main className="flex-1 overflow-y-auto">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
              {/* Header */}
              <header className="mb-10">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    {/* Mobile sidebar toggle */}
                    <button
                      onClick={() => setSidebarOpen(true)}
                      className="md:hidden text-muted-foreground hover:text-foreground p-1"
                      aria-label="Open history"
                    >
                      <FiChevronRight size={20} />
                    </button>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <FaLinkedin size={22} className="text-foreground" />
                        <h1 className="font-serif font-bold text-2xl sm:text-3xl tracking-tight text-foreground">
                          LinkedIn Post Generator Studio
                        </h1>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1 font-sans">
                        Craft compelling posts with AI-powered writing and image generation
                      </p>
                    </div>
                  </div>

                  {/* Sample Data Toggle */}
                  <div className="flex items-center gap-2 flex-shrink-0 pt-1">
                    <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">
                      Sample Data
                    </Label>
                    <Switch
                      id="sample-toggle"
                      checked={showSampleData}
                      onCheckedChange={setShowSampleData}
                    />
                  </div>
                </div>
                <Separator className="mt-6" />
              </header>

              {/* Topic Input */}
              <section className="mb-6">
                <Label htmlFor="topic-input" className="text-xs uppercase tracking-widest text-muted-foreground font-sans mb-2 block">
                  Topic
                </Label>
                <Textarea
                  id="topic-input"
                  placeholder="What do you want to post about?"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  rows={3}
                  className="bg-card border-border text-foreground placeholder:text-muted-foreground/50 text-sm font-sans resize-none focus:ring-1 focus:ring-ring"
                />
              </section>

              {/* Options Bar */}
              <section className="mb-6">
                <div className="flex flex-col sm:flex-row gap-4 sm:gap-8">
                  {/* Tone */}
                  <div>
                    <Label className="text-xs uppercase tracking-widest text-muted-foreground font-sans mb-2 block">
                      Tone
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {TONES.map((t) => (
                        <button
                          key={t}
                          onClick={() => setTone(t)}
                          className={`px-3 py-1.5 text-xs font-sans border transition-colors ${tone === t ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-border hover:bg-secondary'}`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Length */}
                  <div>
                    <Label className="text-xs uppercase tracking-widest text-muted-foreground font-sans mb-2 block">
                      Length
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {LENGTHS.map((l) => (
                        <button
                          key={l}
                          onClick={() => setLength(l)}
                          className={`px-3 py-1.5 text-xs font-sans border transition-colors ${length === l ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-border hover:bg-secondary'}`}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Generate Post Button */}
              <section className="mb-8">
                <Button
                  onClick={handleGeneratePost}
                  disabled={!topic.trim() || isGeneratingPost}
                  className="w-full sm:w-auto px-8 py-2.5 text-sm font-sans font-medium"
                >
                  {isGeneratingPost ? (
                    <>
                      <FiRefreshCw size={14} className="mr-2 animate-spin" />
                      Generating Post...
                    </>
                  ) : (
                    <>
                      <FiSend size={14} className="mr-2" />
                      Generate Post
                    </>
                  )}
                </Button>
              </section>

              {/* Post Error */}
              {postError && (
                <Card className="border border-destructive/30 bg-destructive/5 mb-6">
                  <CardContent className="p-4">
                    <p className="text-sm text-destructive font-sans">{postError}</p>
                  </CardContent>
                </Card>
              )}

              {/* Post Loading Skeleton */}
              {isGeneratingPost && <PostSkeleton />}

              {/* Post Output */}
              {generatedPost && !isGeneratingPost && (
                <div ref={postOutputRef} className="mb-8 space-y-4">
                  {/* Hook Preview */}
                  {generatedPost.hook && (
                    <div className="border-l-2 border-foreground pl-4 py-1">
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">
                        Hook
                      </p>
                      <p className="text-sm font-serif font-medium text-foreground italic leading-relaxed">
                        {generatedPost.hook}
                      </p>
                    </div>
                  )}

                  {/* Editable Post Content */}
                  <Card className="border border-border">
                    <CardHeader className="pb-2 pt-4 px-5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FiEdit3 size={13} className="text-muted-foreground" />
                          <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground font-sans font-medium">
                            Post Content
                          </CardTitle>
                        </div>
                        <div className="flex items-center gap-1">
                          {/* Copy */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCopy(editableContent)}
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                            aria-label="Copy to clipboard"
                          >
                            {copySuccess ? <FiCheck size={14} /> : <FiCopy size={14} />}
                          </Button>
                          {/* Regenerate */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleGeneratePost}
                            disabled={isGeneratingPost || !topic.trim()}
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                            aria-label="Regenerate post"
                          >
                            <FiRefreshCw size={14} />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="px-5 pb-5">
                      <Textarea
                        value={editableContent}
                        onChange={(e) => setEditableContent(e.target.value)}
                        rows={10}
                        className="bg-background border-border text-foreground text-sm font-sans resize-y leading-relaxed"
                      />

                      {/* Character Count & Meta */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
                        <span className="text-xs text-muted-foreground font-mono">
                          {charCount} characters
                        </span>
                        <div className="flex items-center gap-2">
                          {generatedPost.tone_used && (
                            <Badge variant="secondary" className="text-[10px] font-sans font-normal">
                              {generatedPost.tone_used}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Hashtags */}
                  {generatedPost.hashtags && (
                    <div className="px-1">
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1.5">
                        Hashtags
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {generatedPost.hashtags.split(/\s+/).filter(Boolean).map((tag, i) => (
                          <Badge key={i} variant="outline" className="text-xs font-sans font-normal text-muted-foreground">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Engagement Tip */}
                  {generatedPost.engagement_tip && (
                    <Card className="border border-border bg-secondary/30">
                      <CardContent className="p-4">
                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">
                          Engagement Tip
                        </p>
                        <p className="text-xs text-foreground/80 font-sans leading-relaxed">
                          {generatedPost.engagement_tip}
                        </p>
                      </CardContent>
                    </Card>
                  )}

                  <Separator />

                  {/* Generate Image Button */}
                  <div>
                    <Button
                      onClick={handleGenerateImage}
                      disabled={!editableContent.trim() || isGeneratingImage}
                      variant="outline"
                      className="w-full sm:w-auto px-8 py-2.5 text-sm font-sans font-medium"
                    >
                      {isGeneratingImage ? (
                        <>
                          <FiRefreshCw size={14} className="mr-2 animate-spin" />
                          Generating Image...
                        </>
                      ) : (
                        <>
                          <FiImage size={14} className="mr-2" />
                          Generate Image
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}

              {/* Image Error */}
              {imageError && (
                <Card className="border border-destructive/30 bg-destructive/5 mb-6">
                  <CardContent className="p-4">
                    <p className="text-sm text-destructive font-sans">{imageError}</p>
                  </CardContent>
                </Card>
              )}

              {/* Image Loading Skeleton */}
              {isGeneratingImage && <ImageSkeleton />}

              {/* Image Output */}
              {generatedImage && generatedImage.imageUrl && !isGeneratingImage && (
                <div ref={imageOutputRef} className="mb-8 space-y-4">
                  <Card className="border border-border overflow-hidden">
                    <div className="relative group">
                      <img
                        src={generatedImage.imageUrl}
                        alt={generatedImage.recommended_alt_text ?? 'Generated LinkedIn post image'}
                        className="w-full object-contain max-h-[500px] bg-muted"
                      />
                      {/* Image Actions Overlay */}
                      <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <a
                          href={generatedImage.imageUrl}
                          download="linkedin-post-image.png"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-card/90 border border-border p-2 text-foreground hover:bg-card transition-colors"
                          aria-label="Download image"
                        >
                          <FiDownload size={14} />
                        </a>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleGenerateImage}
                          disabled={isGeneratingImage}
                          className="h-8 w-8 p-0 bg-card/90"
                          aria-label="Regenerate image"
                        >
                          <FiRefreshCw size={14} />
                        </Button>
                      </div>
                    </div>

                    <CardContent className="p-5 space-y-3">
                      {/* Image Description */}
                      {generatedImage.image_description && (
                        <div>
                          <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">
                            Description
                          </p>
                          <p className="text-sm text-foreground/80 font-sans leading-relaxed">
                            {generatedImage.image_description}
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-4">
                        {/* Visual Style */}
                        {generatedImage.visual_style && (
                          <div>
                            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-0.5">
                              Style
                            </p>
                            <p className="text-xs text-foreground/70 font-sans">
                              {generatedImage.visual_style}
                            </p>
                          </div>
                        )}

                        {/* Color Palette */}
                        {generatedImage.color_palette && (
                          <div>
                            <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-0.5">
                              Palette
                            </p>
                            <p className="text-xs text-foreground/70 font-sans">
                              {generatedImage.color_palette}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Alt Text */}
                      {generatedImage.recommended_alt_text && (
                        <div>
                          <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-0.5">
                            Alt Text
                          </p>
                          <p className="text-xs text-muted-foreground font-sans italic leading-relaxed">
                            {generatedImage.recommended_alt_text}
                          </p>
                        </div>
                      )}

                      {/* Download Button (always visible) */}
                      <div className="pt-1">
                        <a
                          href={generatedImage.imageUrl}
                          download="linkedin-post-image.png"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-foreground font-sans border border-border px-3 py-1.5 hover:bg-secondary transition-colors"
                        >
                          <FiDownload size={12} />
                          Download Image
                        </a>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* Empty State (no generation yet, no sample data) */}
              {!generatedPost && !isGeneratingPost && !showSampleData && (
                <div className="text-center py-16 border border-dashed border-border">
                  <FaLinkedin size={32} className="mx-auto text-muted-foreground/30 mb-4" />
                  <p className="text-sm text-muted-foreground font-sans mb-1">
                    Enter a topic and click Generate Post to get started
                  </p>
                  <p className="text-xs text-muted-foreground/60 font-sans">
                    Choose your preferred tone and length, then let AI craft your LinkedIn post
                  </p>
                </div>
              )}

              {/* Agent Info */}
              <AgentInfoCard activeAgentId={activeAgentId} />
            </div>
          </main>
        </div>
      </div>
    </ErrorBoundary>
  )
}
