# Viral detection pipeline (Auto Clipping)

Modular helpers for the viral moment detection pipeline. Used by `clipReasoningService` and the Auto Clipping upload flow.

## Pipeline overview

1. **Transcription** – `transcriptionService.transcribe(audioFile)` returns text + `segments` (start, end, text).
2. **Segment index selection** – LLM returns `start_segment_index` / `end_segment_index` (no timestamps).
3. **Transcript windowing** – `createTranscriptWindows(segments, 45, 15)` for overlapping 45s windows, 15s overlap.
4. **Per-window LLM** – Each window is scored by `scriptService.generateScript()`; responses parsed as index-based moments.
5. **Aggregation** – `aggregateAndDeduplicate()`: sort by score, dedupe overlaps, then **setup/payoff expansion** via `expandClipBoundaries()`, then **behavioral scoring** via `mapIndicesToMoments(..., segmentSignals)`.
6. **Silence snapping** – In upload flow: `refineBoundariesWithSilence(audioBuffer, start, end)` (see `@/lib/silenceBoundaries`).
7. **Quality validation** – `clipQualityValidator(clip, transcriptSegments)` in `clipHelpers` before storing in `state.generatedClips`.

## Modules

- **types** – `TranscriptSegment`, `TranscriptWindow`, `SegmentSignals`, `ViralMoment`, `ViralMomentFromLLM`, `ExpandClipBoundariesOptions`.
- **transcriptWindows** – `createTranscriptWindows(segments, windowSeconds?, overlapSeconds?)`.
- **segmentSignals** – `computeSegmentSignals(segment, previousSegment)`, `computeAllSegmentSignals(segments)`.
- **boundaryExpansion** – `expandClipBoundaries(segments, startIdx, endIdx, options)` (setup/payoff, 10–60s, reserved ranges).
- **scoring** – `blendClipScore(llm, emotional, pace)`, `mapIndicesToMoments(indexMoments, segments, duration, segmentSignals?)`.
- **aggregation** – `aggregateAndDeduplicate(allIndexMoments, segments, duration, maxClips)`.

## Usage

- **clipReasoningService** – Imports types, `createTranscriptWindows`, `aggregateAndDeduplicate`; keeps parsing, prompt building, and LLM calls.
- **clipHelpers** – `GeneratedClip`, `clipQualityValidator`, fallback clip generation (unchanged).
- **Upload flow** – Builds segments from transcription, calls `findViralMoments`, maps to `GeneratedClip` with `rawLLMBoundaries` / `refinedBoundaries`, runs silence refinement and `clipQualityValidator`.
