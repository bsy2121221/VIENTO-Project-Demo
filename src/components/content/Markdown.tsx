import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Info } from 'lucide-react'
import { cn } from '@/lib/format'

/**
 * Small, safe Markdown renderer for admin-written content (CMS pages, help centre, home "rich text" blocks).
 * Supports: # to #### headings, paragraphs, - / * / 1. lists, > notes, --- rules, ![pictures](url), and inline
 * **bold**, *italic*, `code` and [links](url). Raw HTML is never rendered (it shows as text); links and pictures
 * only accept site paths (/...), http(s)://, mailto: and tel: (pictures: site paths and http(s) only).
 */

/** A site path or an http(s) / mailto / tel URL; null for anything else (javascript:, data: ...). */
export function safeUrl(url: string, kind: 'link' | 'image' = 'link'): string | null {
  const u = url.trim()
  if (!u || /\s/.test(u) || u.includes('\\')) return null
  if (u.startsWith('/')) return u.startsWith('//') ? null : u
  if (/^https?:\/\//i.test(u)) return u
  if (kind === 'link' && /^(mailto|tel):/i.test(u)) return u
  return null
}

const INLINE = /(\*\*[^*]+?\*\*|`[^`]+`|!\[[^\]]*\]\([^)\s]+\)|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*?\*|_[^_\s][^_]*?_)/g

/** Renders inline Markdown (bold, italic, code, links, pictures) as React nodes. */
export function renderInline(text: string, keyPrefix = 'i'): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const m of text.matchAll(INLINE)) {
    const token = m[0]
    const at = m.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const key = `${keyPrefix}-${n++}`
    if (token.startsWith('**')) out.push(<strong key={key} className="font-semibold text-navy-900">{renderInline(token.slice(2, -2), key)}</strong>)
    else if (token.startsWith('`')) out.push(<code key={key} className="rounded bg-slate-100 px-1 py-0.5 text-[0.9em]">{token.slice(1, -1)}</code>)
    else if (token.startsWith('![')) {
      const [, alt = '', src = ''] = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(token) ?? []
      const url = safeUrl(src, 'image')
      out.push(url ? <img key={key} src={url} alt={alt} loading="lazy" className="inline-block max-h-64 rounded-xl" /> : alt)
    } else if (token.startsWith('[')) {
      const [, label = '', href = ''] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token) ?? []
      const url = safeUrl(href)
      const children = renderInline(label, key)
      if (!url) out.push(<Fragment key={key}>{children}</Fragment>)
      else if (url.startsWith('/'))
        out.push(
          <Link key={key} to={url} className="font-semibold text-navy-700 underline underline-offset-2 hover:text-navy-900">
            {children}
          </Link>,
        )
      else
        out.push(
          <a key={key} href={url} target={/^https?:/i.test(url) ? '_blank' : undefined} rel="noopener noreferrer" className="font-semibold text-navy-700 underline underline-offset-2 hover:text-navy-900">
            {children}
          </a>,
        )
    } else out.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>)
    last = at + token.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Inline Markdown only (for one-line texts such as banner subtitles). */
export function InlineMarkdown({ text, className }: { text?: string; className?: string }) {
  if (!text) return null
  return <span className={className}>{renderInline(text)}</span>
}

type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'note'; text: string }
  | { kind: 'image'; alt: string; src: string }
  | { kind: 'rule' }

function parse(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) blocks.push({ kind: 'paragraph', text: para.join(' ') })
    para = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim()
    if (!line) {
      flush()
      continue
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      blocks.push({ kind: 'heading', level: heading[1]!.length, text: heading[2]!.trim() })
      continue
    }
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      flush()
      blocks.push({ kind: 'rule' })
      continue
    }
    const image = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(line)
    if (image) {
      flush()
      blocks.push({ kind: 'image', alt: image[1]!, src: image[2]! })
      continue
    }
    if (line.startsWith('>')) {
      flush()
      const note = [line.replace(/^>\s?/, '')]
      while (i + 1 < lines.length && lines[i + 1]!.trim().startsWith('>')) note.push(lines[++i]!.trim().replace(/^>\s?/, ''))
      blocks.push({ kind: 'note', text: note.join(' ') })
      continue
    }
    const bullet = /^[-*+]\s+(.*)$/.exec(line)
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line)
    if (bullet || numbered) {
      flush()
      const ordered = !!numbered
      const items = [(bullet ?? numbered)![1]!]
      while (i + 1 < lines.length) {
        const next = lines[i + 1]!.trim()
        const m = ordered ? /^\d+[.)]\s+(.*)$/.exec(next) : /^[-*+]\s+(.*)$/.exec(next)
        if (!m) break
        items.push(m[1]!)
        i++
      }
      blocks.push({ kind: 'list', ordered, items })
      continue
    }
    para.push(line)
  }
  flush()
  return blocks
}

const HEADING_CLASS: Record<number, string> = {
  1: 'text-3xl font-extrabold',
  2: 'mt-8 text-xl font-bold first:mt-0',
  3: 'mt-6 text-base font-bold first:mt-0',
  4: 'mt-4 text-sm font-bold uppercase tracking-wide text-slate-500 first:mt-0',
}

function renderBlock(b: Block, key: string, tone: 'light' | 'dark'): ReactNode {
  const text = tone === 'dark' ? 'text-navy-100' : 'text-slate-600'
  switch (b.kind) {
    case 'heading': {
      const Tag = (`h${Math.min(b.level + 1, 6)}` as 'h2')
      return (
        <Tag key={key} className={cn(HEADING_CLASS[b.level], tone === 'dark' ? 'text-white' : 'text-navy-900')}>
          {renderInline(b.text, key)}
        </Tag>
      )
    }
    case 'paragraph':
      return (
        <p key={key} className={cn('mt-3 leading-relaxed first:mt-0', text)}>
          {renderInline(b.text, key)}
        </p>
      )
    case 'list': {
      const Tag = b.ordered ? 'ol' : 'ul'
      return (
        <Tag key={key} className={cn('mt-3 space-y-1.5 pl-5 leading-relaxed first:mt-0', b.ordered ? 'list-decimal' : 'list-disc', text)}>
          {b.items.map((item, i) => (
            <li key={i}>{renderInline(item, `${key}-${i}`)}</li>
          ))}
        </Tag>
      )
    }
    case 'note':
      return (
        <div key={key} className="mt-4 flex gap-3 rounded-xl border border-gold-200 bg-gold-50/60 px-4 py-3 text-sm text-navy-800 first:mt-0">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" aria-hidden />
          <p>{renderInline(b.text, key)}</p>
        </div>
      )
    case 'image': {
      const url = safeUrl(b.src, 'image')
      return url ? <img key={key} src={url} alt={b.alt} loading="lazy" className="mt-5 w-full max-w-xl rounded-2xl object-cover shadow-lg first:mt-0" /> : null
    }
    case 'rule':
      return <hr key={key} className="my-6 border-slate-200" />
  }
}

/**
 * Renders Markdown. `faq`: every ### heading becomes a question that opens to show the text below it.
 * `dark`: light text for dark backgrounds.
 */
export default function Markdown({ source, className, faq = false, tone = 'light' }: { source?: string; className?: string; faq?: boolean; tone?: 'light' | 'dark' }) {
  const blocks = parse(source ?? '')
  if (!faq) return <div className={className}>{blocks.map((b, i) => renderBlock(b, `b${i}`, tone))}</div>

  // FAQ: group blocks under each level-3 heading into a <details>.
  const nodes: ReactNode[] = []
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]!
    if (b.kind === 'heading' && b.level === 3) {
      const answer: Block[] = []
      while (i + 1 < blocks.length && !(blocks[i + 1]!.kind === 'heading' && (blocks[i + 1] as { level: number }).level <= 3)) answer.push(blocks[++i]!)
      nodes.push(
        <details key={`q${i}`} className="group mt-2 rounded-xl border border-slate-200 bg-white first:mt-0 open:shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm font-semibold text-navy-900 marker:hidden">
            <span>{renderInline(b.text, `q${i}`)}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
          </summary>
          <div className="border-t border-slate-100 px-4 pt-2 pb-4 text-sm">{answer.map((a, j) => renderBlock(a, `q${i}-${j}`, tone))}</div>
        </details>,
      )
    } else nodes.push(renderBlock(b, `b${i}`, tone))
  }
  return <div className={className}>{nodes}</div>
}
