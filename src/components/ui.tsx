import React from 'react';
import { Link } from 'react-router-dom';
import type { Raga, Song, Tala } from '../lib/types';
import { angaSpans, describeAngas } from '../lib/audio/metronome';
import { Heart, ArrowRight, Clock } from './icons';
import { useLibrary } from '../lib/library';

export const Badge = ({ kind, children }: { kind: 'verified' | 'predicted' | 'unknown' | 'plain'; children: React.ReactNode }) => (
  <span className={`badge ${kind === 'plain' ? '' : `badge-${kind}`}`}>
    <i className="dot" aria-hidden="true" />
    {children}
  </span>
);

export const SWARA_LABELS = ['S', 'R1', 'R2', 'G2', 'G3', 'M1', 'M2', 'P', 'D1', 'D2', 'N2', 'N3'];

export function SwaraStrip({ notes, showLabels = true }: { notes: number[]; showLabels?: boolean }) {
  const set = new Set(notes.map((n) => ((n % 12) + 12) % 12));
  return (
    <div className="swara-strip" role="img" aria-label={`Scale uses ${[...set].map((n) => SWARA_LABELS[n]).join(', ')}`}>
      {SWARA_LABELS.map((label, i) => (
        <div key={label} className={`swara-cell ${set.has(i) ? 'on' : ''} ${i === 0 ? 'sa' : ''}`}>
          {showLabels && set.has(i) ? label : ''}
        </div>
      ))}
    </div>
  );
}

export function SectionHead({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="row between wrap gap-12" style={{ marginBottom: 18 }}>
      <div>
        {eyebrow && <div className="eyebrow" style={{ marginBottom: 8 }}>{eyebrow}</div>}
        <h2 className="h2">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function FavouriteButton({ kind, refId, label = false }: { kind: string; refId: string; label?: boolean }) {
  const { isFavourite, toggleFavourite } = useLibrary();
  const active = isFavourite(kind, refId);
  return (
    <button
      type="button"
      className={label ? 'btn btn-ghost btn-sm' : 'icon-btn'}
      aria-pressed={active}
      aria-label={active ? 'Remove from favourites' : 'Save to favourites'}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavourite(kind, refId); }}
      style={active ? { color: 'var(--ember)', borderColor: 'color-mix(in srgb, var(--ember) 40%, transparent)' } : undefined}
    >
      <Heart size={17} filled={active} />
      {label && (active ? 'Saved' : 'Save')}
    </button>
  );
}

export function RagaCard({ raga }: { raga: Raga }) {
  return (
    <Link to={`/ragas/${raga.id}`} className="card card-link card-pad fade-up">
      <div className="row between" style={{ gap: 10, alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div className="row gap-8" style={{ marginBottom: 4 }}>
            <span className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>{raga.name}</span>
            {raga.category === 'melakarta' && raga.melakartaNumber && (
              <span className="chip chip-ember tiny" style={{ padding: '2px 8px' }}>mela {raga.melakartaNumber}</span>
            )}
          </div>
          <div className="small muted" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span>{raga.category === 'melakarta' ? 'Melakarta' : raga.tradition === 'Hindustani' ? 'Hindustani' : 'Janya'}</span>
            {raga.songCount > 0 && <span>· {raga.songCount} song{raga.songCount === 1 ? '' : 's'}</span>}
            {raga.timeOfDay && <span>· {raga.timeOfDay.split(/[,;]/)[0]}</span>}
          </div>
        </div>
        <FavouriteButton kind="raga" refId={raga.id} />
      </div>
      <div style={{ marginTop: 14 }}>
        <SwaraStrip notes={raga.arohana} />
      </div>
    </Link>
  );
}

export function SongRow({ song, index }: { song: Song; index?: number }) {
  return (
    <Link to={`/songs/${song.id}`} className="list-row">
      {index !== undefined && <span className="list-index">{String(index + 1).padStart(2, '0')}</span>}
      <div style={{ minWidth: 0 }}>
        <div className="list-title">{song.title}</div>
        <div className="list-sub">
          {[song.composer, song.film, song.singer].filter(Boolean).join(' · ') || song.kind}
        </div>
      </div>
      <div className="list-meta">
        {song.ragaId && !song.ragaName ? null : song.ragaName ? <span className="chip chip-accent">{song.ragaName}</span> : null}
        {song.talaName && <span className="chip">{song.talaName}</span>}
      </div>
    </Link>
  );
}

export function TalaBadge({ tala }: { tala: Tala }) {
  return (
    <span className="chip chip-indigo">
      {tala.commonName} · {tala.beats} beats
    </span>
  );
}

export function TalaDiagram({ tala, activeBeat = -1 }: { tala: Tala; activeBeat?: number }) {
  const spans = angaSpans(tala);
  const size = 300;
  const cx = size / 2, cy = size / 2;
  const radius = size * 0.32;
  const beatR = 12;
  const angaLabel = (n: number) => (n === 2 ? 'O' : n === 1 ? 'U' : `|${n}`);

  return (
    <div className="tala-cycle">
      <svg viewBox={`0 0 ${size} ${size}`} className="tala-svg" role="img" aria-label={`${tala.name}: ${describeAngas(tala)}`}>
        {spans.map((span) => {
          const startAngle = (span.from / tala.beats) * Math.PI * 2 - Math.PI / 2;
          const endAngle = ((span.from + span.length) / tala.beats) * Math.PI * 2 - Math.PI / 2;
          const r = radius + 24;
          const large = endAngle - startAngle > Math.PI ? 1 : 0;
          const x1 = cx + Math.cos(startAngle) * r, y1 = cy + Math.sin(startAngle) * r;
          const x2 = cx + Math.cos(endAngle) * r, y2 = cy + Math.sin(endAngle) * r;
          const midAngle = (startAngle + endAngle) / 2;
          const lx = cx + Math.cos(midAngle) * (radius + 46);
          const ly = cy + Math.sin(midAngle) * (radius + 46);
          const colour = span.label === 'drutam' ? 'var(--indigo)' : span.label === 'anudrutam' ? 'var(--faint)' : 'var(--accent)';
          return (
            <g key={span.index}>
              <path
                d={`M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`}
                fill="none"
                stroke={colour}
                strokeOpacity={0.55}
                strokeWidth={5}
                strokeLinecap="round"
              />
              <text x={lx} y={ly + 4} textAnchor="middle" fontSize={13} fontWeight={600} fill={colour} fontFamily="var(--font-body)">
                {angaLabel(span.length)}
              </text>
            </g>
          );
        })}
        {Array.from({ length: tala.beats }).map((_, i) => {
          const angle = (i / tala.beats) * Math.PI * 2 - Math.PI / 2;
          const x = cx + Math.cos(angle) * radius;
          const y = cy + Math.sin(angle) * radius;
          const isStart = spans.some((s) => s.from === i);
          const active = i === activeBeat;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={active ? beatR + 5 : beatR} fill={active ? 'var(--accent)' : isStart ? 'var(--ember)' : 'var(--surface-3)'} stroke={isStart ? 'transparent' : 'var(--line)'} strokeWidth={1.5} />
              <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={active || isStart ? 600 : 400} fill={active || isStart ? '#fff' : 'var(--ink-2)'} fontFamily="var(--font-body)">
                {i + 1}
              </text>
            </g>
          );
        })}
        <text x={cx} y={cy - 8} textAnchor="middle" fontSize={11} fill="var(--muted)" fontFamily="var(--font-body)" letterSpacing="2.5">
          {tala.jati.toUpperCase()}
        </text>
        <text x={cx} y={cy + 18} textAnchor="middle" fontSize={26} fill="var(--ink)" fontFamily="var(--font-display)">
          {describeAngas(tala)}
        </text>
        <text x={cx} y={cy + 40} textAnchor="middle" fontSize={10.5} fill="var(--faint)" fontFamily="var(--font-body)" letterSpacing="1.5">
          {tala.beats} AKSARAS
        </text>
      </svg>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--ink-2)', marginBottom: 6 }}>{title}</div>
      {children}
    </div>
  );
}

export function LinkArrow({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="row gap-8 small" style={{ color: 'var(--accent-soft)' }}>
      {children} <ArrowRight size={15} />
    </Link>
  );
}

export function TimeOfDay({ value }: { value: string }) {
  if (!value) return null;
  return (
    <span className="row gap-8 small muted">
      <Clock size={14} /> {value}
    </span>
  );
}
