import {
  DEFAULT_VIEW,
  type Song,
  type ViewSettings,
  viewSong,
} from '@eventuras/scribo-music-core/song';
import { type CSSProperties, type JSX, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons.js';
import { type ChordsLabels, useLabels } from './labels.js';
import { SongReader } from './reader.js';
import { formatShift } from './view-controls.js';

/** Pixels a second the lyrics scroll at a speed level from 1 to 10. */
export const scrollSpeed = (level: number): number => level * 9;

/** The part of the browser's WakeLockSentinel that play mode uses. */
interface WakeLock {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
  removeEventListener(type: 'release', listener: () => void): void;
}

export interface PlayModeProps {
  song: Song;
  /** The title to show in place of the song's own; see `SongReader`. */
  title?: string;
  /** How the song is shown. Without `onViewChange`, play mode keeps the view itself. */
  view?: ViewSettings;
  /** Called when the player transposes; makes `view` controlled. */
  onViewChange?: (view: ViewSettings) => void;
  /** Called when the player leaves: the back button or Escape. */
  onClose: () => void;
  /** The speed level to start at, from 1 to 10. */
  initialSpeed?: number;
  /** The text size to start at, in pixels. */
  initialSize?: number;
  labels?: Partial<ChordsLabels>;
}

/**
 * A song on the whole screen for playing from: large text, lyrics that scroll
 * by themselves at a speed the player sets, started and stopped with a tap or
 * the space bar. The screen is kept on where the browser allows it. Drawn from
 * the song model; it needs no editor.
 */
export function PlayMode({
  song,
  title,
  view: givenView = DEFAULT_VIEW,
  onViewChange,
  onClose,
  initialSpeed = 3,
  initialSize = 22,
  labels: own,
}: PlayModeProps): JSX.Element {
  const labels = useLabels(own);
  const [ownView, setOwnView] = useState(givenView);
  const view = onViewChange ? givenView : ownView;
  const setView = onViewChange ?? setOwnView;
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(initialSpeed);
  const [size, setSize] = useState(initialSize);
  const [awake, setAwake] = useState<boolean | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => viewSong(song, view), [song, view]);

  // Space starts and stops; Escape leaves.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const inControl = target !== null && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(target.tagName);
      if (event.code === 'Space' && !inControl) {
        event.preventDefault();
        setPlaying((current) => !current);
      } else if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The position is kept as a fraction, and taken from the element again when
  // the player has scrolled by hand.
  useEffect(() => {
    const element = scroller.current;
    if (!playing || !element) return;
    let frame = 0;
    let last = performance.now();
    let position = element.scrollTop;
    const tick = (now: number) => {
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (Math.abs(element.scrollTop - Math.round(position)) > 2) position = element.scrollTop;
      position += scrollSpeed(speed) * seconds;
      element.scrollTop = position;
      if (element.scrollTop + element.clientHeight >= element.scrollHeight - 1) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed]);

  // Keeps the screen on, where the browser has a wake lock to give. The
  // browser takes the lock back when the page is hidden, so it is asked for
  // again when the page is shown, and `awake` says whether it is held now.
  useEffect(() => {
    const wakeLock = (
      navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLock> } }
    ).wakeLock;
    if (!wakeLock) {
      setAwake(false);
      return;
    }
    let lock: WakeLock | undefined;
    let asking = false;
    let gone = false;
    const onRelease = () => {
      lock = undefined;
      if (!gone) setAwake(false);
    };
    const ask = () => {
      if (gone || asking || lock || document.visibilityState === 'hidden') return;
      asking = true;
      wakeLock.request('screen').then(
        (given) => {
          asking = false;
          if (gone) {
            void given.release();
            return;
          }
          lock = given;
          given.addEventListener('release', onRelease);
          setAwake(true);
        },
        () => {
          asking = false;
          if (!gone) setAwake(false);
        }
      );
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      lock?.removeEventListener('release', onRelease);
      void lock?.release();
    };
  }, []);

  const facts = [
    shown.meta.key,
    view.capo > 0 ? labels.capoFret(view.capo) : undefined,
    shown.meta.tempo ? labels.tempo(shown.meta.tempo) : undefined,
  ].filter(Boolean);
  const toggle = () => setPlaying((current) => !current);

  return (
    <div
      className="scribo-chords-play"
      style={{ '--scribo-chords-play-size': `${size}px` } as CSSProperties}
      data-playing={playing || undefined}
    >
      <header className="scribo-chords-play-head">
        <button
          type="button"
          className="scribo-chords-play-back"
          aria-label={labels.back}
          onClick={onClose}
        >
          <Icon name="back" size={24} />
        </button>
        <div className="scribo-chords-play-title">
          <h2>{title ?? shown.title}</h2>
          <p>{facts.join(' · ')}</p>
        </div>
        <div className="scribo-chords-play-transpose" role="group" aria-label={labels.transpose}>
          <button
            type="button"
            aria-label={labels.transposeDown}
            onClick={() => setView({ ...view, transpose: view.transpose - 1 })}
          >
            <Icon name="minus" size={22} />
          </button>
          <output aria-label={labels.transposed}>
            {view.transpose === 0 ? (shown.meta.key ?? '±0') : formatShift(view.transpose)}
          </output>
          <button
            type="button"
            aria-label={labels.transposeUp}
            onClick={() => setView({ ...view, transpose: view.transpose + 1 })}
          >
            <Icon name="plus" size={22} />
          </button>
        </div>
      </header>
      <div
        className="scribo-chords-play-scroll"
        ref={scroller}
        onClick={toggle}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard.
        tabIndex={0}
        role="region"
        aria-label={labels.lyrics}
      >
        <SongReader song={song} title={title} view={view} header={false} labels={own} />
        <div className="scribo-chords-play-end" aria-hidden="true" />
      </div>
      <footer className="scribo-chords-play-bar">
        <div className="scribo-chords-play-row">
          <button
            type="button"
            className="scribo-chords-play-go"
            aria-label={playing ? labels.stop : labels.start}
            onClick={toggle}
          >
            <Icon name={playing ? 'pause' : 'play'} size={36} />
          </button>
          <div className="scribo-chords-play-speed">
            <div className="scribo-chords-play-speed-head">
              <span>{labels.autoscroll}</span>
              <b>{labels.speed(speed)}</b>
            </div>
            <div className="scribo-chords-play-speed-control">
              <button
                type="button"
                aria-label={labels.slower}
                onClick={() => setSpeed((current) => Math.max(1, current - 1))}
              >
                <Icon name="minus" />
              </button>
              <input
                type="range"
                min={1}
                max={10}
                value={speed}
                aria-label={labels.speedSlider}
                onChange={(event) => setSpeed(Number(event.target.value))}
              />
              <button
                type="button"
                aria-label={labels.faster}
                onClick={() => setSpeed((current) => Math.min(10, current + 1))}
              >
                <Icon name="plus" />
              </button>
            </div>
          </div>
        </div>
        <div className="scribo-chords-play-foot">
          <span>
            {awake === null ? '' : awake ? labels.screenStaysOn : labels.screenMayTurnOff}
          </span>
          <span className="scribo-chords-play-size">
            {labels.textSize}:{' '}
            <button
              type="button"
              aria-label={labels.smallerText}
              onClick={() => setSize((current) => Math.max(14, current - 2))}
            >
              A−
            </button>{' '}
            <button
              type="button"
              aria-label={labels.largerText}
              onClick={() => setSize((current) => Math.min(40, current + 2))}
            >
              A+
            </button>
          </span>
        </div>
      </footer>
    </div>
  );
}
