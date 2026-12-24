"use client";

import { useEffect, useRef, useState } from "react";
import { SampleArt } from "./sample-art";
import { creatorSamples, sampleDuration, sampleMoment } from "./samples";
import type { CreatorSample } from "./samples";
import styles from "./showcase.module.css";

function SampleFrame({
  sample,
  seconds,
  featured = false,
}: {
  sample: CreatorSample;
  seconds: number;
  featured?: boolean;
}) {
  const moment = sampleMoment(sample, seconds);
  return (
    <figure className={`${styles.reel} ${featured ? styles.featured : ""}`}>
      <figcaption className={styles.reelMeta}>
        <span>{sample.category}</span>
        <span>{sample.language}</span>
      </figcaption>
      <div className={styles.reelFrame}>
        <div className={styles.reelHeading}>
          <h3>{sample.title}</h3>
          <div className={styles.track} aria-hidden="true">
            <span
              style={{ transform: `scaleX(${seconds / sampleDuration})` }}
            />
          </div>
        </div>
        <div className={styles.reelVisual}>
          <span className={styles.sceneNumber}>
            0{moment.step + 1} / 0{sample.steps.length}
          </span>
          <SampleArt
            category={sample.category}
            step={moment.step}
            progress={moment.progress}
          />
          <span className={styles.sceneLabel}>{moment.label}</span>
        </div>
        <p className={styles.caption} lang={sample.lang}>
          {moment.caption}
        </p>
      </div>
    </figure>
  );
}

export function CreatorShowcase() {
  const [selected, setSelected] = useState(creatorSamples[0]);
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const section = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const elapsed = useRef(0);

  // Playback starts explicitly, pauses offscreen, and stops at the end.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let lastPaint = last;
    const tick = (now: number) => {
      elapsed.current = Math.min(
        sampleDuration,
        elapsed.current + (now - last) / 1000,
      );
      last = now;
      if (now - lastPaint > 50 || elapsed.current >= sampleDuration) {
        setSeconds(elapsed.current);
        lastPaint = now;
      }
      if (elapsed.current >= sampleDuration) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const onVisibility = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener("visibilitychange", onVisibility);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setPlaying(false);
    });
    if (section.current) observer.observe(section.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [playing]);

  const seek = (value: number) => {
    elapsed.current = value;
    setSeconds(value);
    if (value >= sampleDuration) setPlaying(false);
  };
  const select = (sample: CreatorSample, fromGallery = false) => {
    setSelected(sample);
    setPlaying(false);
    seek(0);
    if (fromGallery) {
      heading.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView({ block: "center", behavior: "instant" });
    }
  };
  const left =
    selected.category === "Fitness" ? creatorSamples[0] : creatorSamples[1];
  const right =
    selected.category === "Learning" ? creatorSamples[0] : creatorSamples[3];
  const moment = sampleMoment(selected, seconds);
  return (
    <>
      <div className={styles.showcase} id="creator-showcase" ref={section}>
        <h2 className={styles.showcaseTitle} ref={heading} tabIndex={-1}>
          Ideas like yours, brought to life
        </h2>
        <div
          className={styles.categories}
          role="group"
          aria-label="Example category"
        >
          {creatorSamples.map((sample) => (
            <button
              key={sample.category}
              type="button"
              aria-pressed={selected.category === sample.category}
              onClick={() => select(sample)}
            >
              {sample.category}
            </button>
          ))}
        </div>
        <div className={styles.frames}>
          <SampleFrame sample={selected} seconds={seconds} featured />
          <SampleFrame sample={left} seconds={seconds} />
          <SampleFrame sample={right} seconds={seconds} />
        </div>
        <div className={styles.playback}>
          <button
            type="button"
            className={styles.playButton}
            aria-controls="creator-showcase"
            onClick={() => {
              if (seconds >= sampleDuration) seek(0);
              setPlaying(!playing);
            }}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {playing ? (
                <path d="M6 4v12M14 4v12" />
              ) : (
                <path d="m6 3 11 7-11 7z" />
              )}
            </svg>
            {playing
              ? "Pause examples"
              : seconds >= sampleDuration
                ? "Replay examples"
                : "Play examples"}
          </button>
          <p>Silent animated examples · captions included</p>
          <label className={styles.seek}>
            <span className={styles.srOnly}>Example playback position</span>
            <input
              type="range"
              min="0"
              max={sampleDuration}
              step="0.1"
              value={seconds}
              onChange={(event) => seek(Number(event.target.value))}
              aria-valuetext={`${seconds.toFixed(1)} of ${sampleDuration} seconds. ${moment.label}`}
            />
            <span>{`00:${Math.floor(seconds).toString().padStart(2, "0")} / 00:12`}</span>
          </label>
        </div>
      </div>
      <section
        id="how-it-works"
        className={styles.workflow}
        aria-labelledby="workflow-title"
      >
        <h2 id="workflow-title">How it works</h2>
        <ol>
          <li>
            <span className={styles.stepIndex}>01</span>
            <h3>Start with an idea.</h3>
            <p>Choose a topic or explore suggestions.</p>
            <div className={styles.workflowArt} aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </li>
          <li>
            <span className={styles.stepIndex}>02</span>
            <h3>Add narration.</h3>
            <p>
              Record your voice, upload audio, or use an available AI voice.
            </p>
            <div className={styles.waveform} aria-hidden="true">
              {[12, 24, 40, 28, 17, 34, 46, 25, 14].map((height, n) => (
                <i key={n} style={{ height }} />
              ))}
            </div>
          </li>
          <li>
            <span className={styles.stepIndex}>03</span>
            <h3>Review and export.</h3>
            <p>Edit captions and diagrams, then download your Reel.</p>
            <div className={styles.exportArt} aria-hidden="true">
              <span>▤</span>
              <span>→</span>
              <span>MP4</span>
            </div>
          </li>
        </ol>
      </section>
      <section
        id="examples"
        className={styles.examples}
        aria-labelledby="examples-title"
      >
        <h2 id="examples-title">Find an example like your idea</h2>
        <div className={styles.exampleGrid}>
          {creatorSamples.map((sample) => (
            <button
              key={sample.category}
              className={styles.example}
              type="button"
              aria-label={`Preview ${sample.category}: ${sample.title}`}
              onClick={() => select(sample, true)}
            >
              <span className={styles.thumbnail} aria-hidden="true">
                <SampleArt
                  category={sample.category}
                  step={sample.category === "Learning" ? 3 : 2}
                  progress={1}
                />
                <span className={styles.thumbnailCaption}>
                  ReelRahi example
                </span>
              </span>
              <span className={styles.exampleCopy}>
                <span className={styles.exampleCategory}>
                  {sample.category} <span>· {sample.language}</span>
                </span>
                <span className={styles.exampleTitle}>{sample.title}</span>
                <span className={styles.exampleSummary} lang={sample.lang}>
                  {sample.summary}
                </span>
                <span className={styles.previewLink}>
                  Preview example <span aria-hidden="true">↗</span>
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
