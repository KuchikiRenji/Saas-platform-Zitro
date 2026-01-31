/**
 * FFmpeg Filter Builders
 * Modular functions to build FFmpeg filter chains
 */
import { getFontPath } from './utils.js';

/**
 * Sanitize any color to FFmpeg drawbox format: 0xRRGGBBAA (exactly 8 hex digits).
 * Call this on every color before using in a drawbox filter to avoid "Invalid 0xRRGGBB[AA] color string".
 */
export function sanitizeDrawboxColor(value) {
  if (value == null || value === '') return '0x000000ff';
  const hex = String(value).replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').slice(0, 8);
  const rgb = hex.slice(0, 6).padStart(6, '0');
  const alpha = hex.length > 6 ? hex.slice(6, 8).padStart(2, '0') : 'ff';
  return '0x' + rgb + alpha;
}

/**
 * Normalize color string to FFmpeg format (0xRRGGBB)
 * Handles: #RRGGBB, RRGGBB, 0xRRGGBB, malformed values
 */
function normalizeColorToFFmpeg(color) {
  if (!color || typeof color !== 'string') return '0xFFFFFF';
  
  // Already in FFmpeg format - validate and fix length
  if (color.startsWith('0x')) {
    const hexPart = color.slice(2).replace(/[^0-9a-fA-F]/g, '');
    return '0x' + hexPart.slice(0, 6).padStart(6, '0');
  }
  
  // Remove # if present
  let hex = color.startsWith('#') ? color.slice(1) : color;
  
  // Remove any non-hex characters
  hex = hex.replace(/[^0-9a-fA-F]/g, '');
  
  // Take only first 6 chars (RGB, no alpha)
  if (hex.length > 6) hex = hex.slice(0, 6);
  
  // Pad if too short
  hex = hex.padStart(6, '0');
  
  return `0x${hex}`;
}

/**
 * Build FFmpeg drawbox color with alpha (0xRRGGBBAA)
 * Opacity: 0-1 or 0-100 (if > 1 we treat as percentage). Result is always 0x + exactly 8 hex digits.
 */
function buildDrawboxColor(rgbColor, opacity) {
  const rgb = normalizeColorToFFmpeg(rgbColor); // 0xRRGGBB
  const raw = Number(opacity);
  const normalized = raw > 1 ? Math.min(100, Math.max(0, raw)) / 100 : Math.max(0, Math.min(1, raw));
  const alphaNum = Math.min(255, Math.max(0, Math.round(normalized * 255)));
  const alphaHex = alphaNum.toString(16).padStart(2, '0').slice(-2); // exactly 2 hex digits
  const result = `${rgb}${alphaHex}`;
  // Defensive: FFmpeg requires exactly 0xRRGGBBAA (8 hex digits). Truncate/pad to avoid invalid strings.
  const hexOnly = result.replace(/^0x/i, '').replace(/[^0-9a-fA-F]/g, '').slice(0, 8);
  const rgbPart = hexOnly.slice(0, 6).padStart(6, '0');
  const alphaPart = hexOnly.length > 6 ? hexOnly.slice(6, 8).padStart(2, '0') : 'ff';
  return '0x' + rgbPart + alphaPart;
}

/**
 * Build caption filters for videos
 */
export function buildCaptionFilters(videos, clipDurations, outputWidth, outputHeight) {
  const filters = [];
  let accumulatedTime = 0;

  videos.forEach((video, index) => {
    const duration = clipDurations?.[index] || 5;

    if (video.caption?.enabled && video.caption?.text) {
      const { caption } = video;
      const startTime = accumulatedTime;
      const endTime = accumulatedTime + duration;

      // Calculate position
      let yPos;
      switch (caption.position) {
        case 'top':
          yPos = Math.round(outputHeight * 0.1);
          break;
        case 'middle':
          yPos = Math.round(outputHeight * 0.5);
          break;
        case 'bottom':
          yPos = Math.round(outputHeight * 0.85);
          break;
        default:
          yPos = Math.round(outputHeight * 0.85);
      }

      // Build caption text filter
      const fontSize = Math.round((caption.format?.fontSize || 20) * (outputWidth / 1080));
      const fontColor = normalizeColorToFFmpeg(caption.format?.color || '#FFFFFF');
      // backgroundOpacity from UI is 0-100; buildDrawboxColor accepts 0-1 or 0-100
      const captionBoxColor = sanitizeDrawboxColor(buildDrawboxColor(
        caption.format?.backgroundColor || '#000000',
        caption.format?.backgroundOpacity ?? 70
      ));

      // Escape text for FFmpeg
      const escapedText = caption.text
        .replace(/'/g, "\\'")
        .replace(/:/g, "\\:")
        .replace(/\[/g, "\\[")
        .replace(/\]/g, "\\]");

      // Use fontfile (path) so Alpine/FFmpeg finds the font; font=Arial Bold is not available on Linux
      // Use drawtext box=1 instead of a separate drawbox: drawbox cannot use text_w/text_h (they exist only in drawtext)
      const fontFamily = caption.format?.fontFamily || 'Arial';
      const fontPath = getFontPath(fontFamily, !!caption.format?.bold, !!caption.format?.italic);
      const boxPad = 10;
      let captionFilter = `drawtext=text='${escapedText}':` +
        `fontfile='${fontPath}':` +
        `fontsize=${fontSize}:` +
        `fontcolor=${fontColor}:` +
        `x=(w-text_w)/2:` +
        `y=${yPos - fontSize / 2}:` +
        `box=1:boxcolor=${captionBoxColor}:boxborderw=${boxPad}`;

      // Add animation if specified
      if (caption.animation === 'fade') {
        // Fade in for 0.5s, fade out for 0.5s
        const fadeInEnd = startTime + 0.5;
        const fadeOutStart = endTime - 0.5;
        captionFilter += `:alpha='if(lt(t,${startTime}),0,if(lt(t,${fadeInEnd}),(t-${startTime})/0.5,if(lt(t,${fadeOutStart}),1,(${endTime}-t)/0.5)))'`;
      } else if (caption.animation === 'slide-up') {
        // Slide up from bottom
        captionFilter = captionFilter.replace(`y=${yPos - fontSize / 2}`,
          `y='if(lt(t-${startTime},0.5),${outputHeight}-(t-${startTime})*${outputHeight * 2},${yPos - fontSize / 2})'`);
      }

      captionFilter += `:enable='between(t,${startTime},${endTime})'`;
      filters.push(captionFilter);
    }

    accumulatedTime += duration;
  });

  return filters;
}

/**
 * Build overlay filters
 */
export function buildOverlayFilters(overlays, outputWidth, outputHeight, totalDuration) {
  const filters = [];

  if (!overlays || overlays.length === 0) return filters;

  overlays.forEach((overlay) => {
    if (!overlay.enabled) return;

    const x = Math.round((overlay.position?.x || 50) / 100 * outputWidth);
    const y = Math.round((overlay.position?.y || 50) / 100 * outputHeight);
    const startTime = overlay.visibility?.start || 0;
    const endTime = overlay.visibility?.end || totalDuration;

    switch (overlay.type) {
      case 'text': {
        const fontSize = Math.round((overlay.style?.fontSize || 24) * (outputWidth / 1080));
        const color = normalizeColorToFFmpeg(overlay.style?.color || '#FFFFFF');
        const escapedText = (overlay.content || '')
          .replace(/'/g, "\\'")
          .replace(/:/g, "\\:")
          .replace(/\[/g, "\\[")
          .replace(/\]/g, "\\]");

        filters.push(
          `drawtext=text='${escapedText}':` +
          `x=${x}:y=${y}:` +
          `fontsize=${fontSize}:` +
          `fontcolor=${color}:` +
          `enable='between(t,${startTime},${endTime})'`
        );
        break;
      }

      case 'watermark':
      case 'logo': {
        // These would require image inputs - handled separately
        // For now, add a placeholder text
        filters.push(
          `drawtext=text='[${overlay.type}]':` +
          `x=${x}:y=${y}:` +
          `fontsize=20:` +
          `fontcolor=0xFFFFFF80:` +
          `enable='between(t,${startTime},${endTime})'`
        );
        break;
      }

      case 'lower-third': {
        const barHeight = 80;
        const barY = outputHeight - 150;
        const bgColor = sanitizeDrawboxColor(buildDrawboxColor(overlay.style?.backgroundColor || '#000000', 0.5));
        const textColor = normalizeColorToFFmpeg(overlay.style?.color || '#FFFFFF');

        // Background bar
        filters.push(
          `drawbox=x=0:y=${barY}:w=${outputWidth}:h=${barHeight}:` +
          `color=${bgColor}:t=fill:` +
          `enable='between(t,${startTime},${endTime})'`
        );

        // Title text
        if (overlay.content) {
          const escapedTitle = overlay.content
            .replace(/'/g, "\\'")
            .replace(/:/g, "\\:")
            .replace(/\[/g, "\\[")
            .replace(/\]/g, "\\]");

          const lowerThirdFontPath = getFontPath('Arial', true, false);
          filters.push(
            `drawtext=text='${escapedTitle}':` +
            `fontfile='${lowerThirdFontPath}':` +
            `x=50:y=${barY + 20}:` +
            `fontsize=28:` +
            `fontcolor=${textColor}:` +
            `enable='between(t,${startTime},${endTime})'`
          );
        }
        break;
      }

      case 'progress-bar': {
        const barHeight = 6;
        const barY = outputHeight - 20;
        const barColor = normalizeColorToFFmpeg(overlay.style?.color || '#00FF00');

        // Dynamic progress bar that grows over time
        filters.push(
          `drawbox=x=0:y=${barY}:` +
          `w='t/${totalDuration}*${outputWidth}':` +
          `h=${barHeight}:` +
          `color=${barColor}:t=fill`
        );
        break;
      }
    }
  });

  return filters;
}

/**
 * Build advanced transition filters
 */
export function buildAdvancedTransitionFilter(type, duration, index, prevDuration) {
  const offset = prevDuration - duration;

  switch (type) {
    case 'zoom-in':
      // Custom zoom effect using scale and fade
      return {
        custom: true,
        filter: `scale=2*iw:2*ih,zoompan=z='1+on/${duration}/4':d=1:s=hd1080,fade=t=in:d=${duration}`
      };

    case 'zoom-out':
      // Reverse zoom effect
      return {
        custom: true,
        filter: `scale=2*iw:2*ih,zoompan=z='2-on/${duration}/4':d=1:s=hd1080,fade=t=in:d=${duration}`
      };

    case 'blur':
      // Blur transition using boxblur
      return {
        custom: true,
        filter: `boxblur=luma_radius='10*(1-t/${duration})':enable='lt(t,${duration})'`
      };

    case 'glitch':
      // Glitch effect with chromatic aberration and displacement
      return {
        custom: true,
        filter: `rgbashift=rh=5*sin(t*10):gh=5*cos(t*10):bh=5*sin(t*5):enable='lt(t,${duration})'`
      };

    case 'rotate':
      // 3D rotation effect
      return {
        custom: true,
        filter: `rotate=a='t/${duration}*PI':c=none:ow=iw:oh=ih`
      };

    case 'cube':
      // Pseudo-3D cube transition (simplified)
      return {
        custom: true,
        filter: `perspective=x0=0:y0=0:x1=iw:y1=0:x2=iw:y2=ih:x3=0:y3=ih:` +
                `x0s='t/${duration}*iw':y0s=0:x1s='iw-t/${duration}*iw':y1s=0:` +
                `x2s='iw-t/${duration}*iw':y2s=ih:x3s='t/${duration}*iw':y3s=ih:` +
                `sense=destination:enable='lt(t,${duration})'`
      };

    default:
      // Use standard xfade for unsupported transitions
      return {
        custom: false,
        type: 'fade',
        duration,
        offset
      };
  }
}

/**
 * Build audio mixing filters with ducking
 */
export function buildAudioFilters(musicIndex, videoCount, clipDurations, backgroundMusic) {
  const filters = [];
  const totalDuration = clipDurations.reduce((sum, d) => sum + (d || 5), 0);
  const musicVolume = (backgroundMusic?.volume || 50) / 100;

  // Process background music
  if (musicIndex >= 0 && backgroundMusic) {
    // Adjust music volume
    let musicFilter = `[${musicIndex}:a]volume=${musicVolume}`;

    // Apply fade in
    if (backgroundMusic.fadeIn) {
      musicFilter += ',afade=t=in:st=0:d=2';
    }

    // Apply fade out
    if (backgroundMusic.fadeOut) {
      musicFilter += `,afade=t=out:st=${totalDuration - 2}:d=2`;
    }

    // Loop the music for the entire duration
    musicFilter += ',aloop=loop=-1:size=2e+09[music]';
    filters.push(musicFilter);

    // For now, skip video audio extraction to avoid complexity
    // Just use background music if provided
    // TODO: Implement proper audio detection and mixing in future

    // Return just the music stream
    return { filters, outputStream: '[music]' };
  }

  // No audio at all
  return { filters: [], outputStream: null };

  /* Future implementation for video audio mixing:

    if (false && videoAudioStreams.length > 0) {
      // Concatenate all video audio
      filters.push(
        `${videoAudioStreams.join('')}concat=n=${videoCount}:v=0:a=1[videoAudio]`
      );

      // Apply ducking if enabled
      if (backgroundMusic.ducking) {
        const duckingAmount = (backgroundMusic.duckingAmount || 50) / 100;

        // Use sidechain compression to duck music when video audio is present
        filters.push(
          `[music][videoAudio]sidechaincompress=` +
          `threshold=0.1:` +
          `ratio=${2 + duckingAmount * 8}:` +
          `attack=10:` +
          `release=100:` +
          `detection=peak[duckedMusic]`,

          // Mix the ducked music with video audio
          `[videoAudio][duckedMusic]amix=inputs=2:duration=first:dropout_transition=2[finalAudio]`
        );

        return { filters, outputStream: '[finalAudio]' };
      } else {
        // Simple mix without ducking
        filters.push(
          `[videoAudio][music]amix=inputs=2:duration=first:dropout_transition=2[finalAudio]`
        );

        return { filters, outputStream: '[finalAudio]' };
      }
    } else {
      // Only background music, no video audio
      return { filters, outputStream: '[music]' };
    }
  }

  // No audio at all
  return { filters, outputStream: null };
  */
}

/**
 * Build complete transition chain with advanced effects
 */
export function buildTransitionChain(videoStreams, transitionSettings, clipDurations) {
  if (!transitionSettings || transitionSettings.type === 'none' || videoStreams.length < 2) {
    // Simple concatenation
    return {
      filters: [`${videoStreams.join('')}concat=n=${videoStreams.length}:v=1:a=0[concatenated]`],
      outputStream: '[concatenated]'
    };
  }

  const filters = [];
  let currentStream = videoStreams[0];

  for (let i = 1; i < videoStreams.length; i++) {
    const prevDuration = clipDurations?.[i - 1] || 5;
    const transition = buildAdvancedTransitionFilter(
      transitionSettings.type,
      transitionSettings.duration,
      i,
      prevDuration
    );

    if (transition.custom) {
      // Apply custom transition effect
      filters.push(
        `${currentStream}${transition.filter}[trans${i}a]`,
        `${videoStreams[i]}${transition.filter}[trans${i}b]`,
        `[trans${i}a][trans${i}b]overlay=enable='between(t,${prevDuration - transitionSettings.duration},${prevDuration})'[xfade${i}]`
      );
    } else {
      // Use standard xfade
      filters.push(
        `${currentStream}${videoStreams[i]}xfade=transition=${transition.type}:` +
        `duration=${transition.duration}:offset=${transition.offset}[xfade${i}]`
      );
    }

    currentStream = `[xfade${i}]`;
  }

  return {
    filters,
    outputStream: currentStream
  };
}