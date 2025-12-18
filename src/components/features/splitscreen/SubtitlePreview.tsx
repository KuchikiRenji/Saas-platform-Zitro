import { CSSProperties } from 'react';
import { Ban } from 'lucide-react';
import type { SubtitleTemplate } from './types';
interface SubtitlePreviewProps {
  template: SubtitleTemplate;
}
const getTextStyle = (template: SubtitleTemplate): CSSProperties => {
  const fontWeight = template.weight === 'black' ? 900 : template.weight === 'bold' ? 700 : 400;
  if (template.color === 'gradient') {
    return {
      fontFamily: template.fontFamily,
      fontStyle: template.style,
      fontWeight,
      textTransform: template.transform,
      background: 'linear-gradient(90deg, var(--color-brand-accent), var(--color-brand-secondary))',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      fontSize: '14px',
      textShadow: template.strokeWidth > 0 ? `0 0 ${template.strokeWidth}px ${template.strokeColor}` : 'none',
    };
  }
  if (template.color === 'split') {
    return {
      fontFamily: template.fontFamily,
      fontStyle: template.style,
      fontWeight,
      textTransform: template.transform,
      background: 'linear-gradient(90deg, var(--color-text-primary) 60%, var(--color-brand-primary) 60%)',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      fontSize: '14px',
    };
  }
  const strokeShadow = template.strokeWidth > 0 ? `
    -${template.strokeWidth}px -${template.strokeWidth}px 0 ${template.strokeColor},
    ${template.strokeWidth}px -${template.strokeWidth}px 0 ${template.strokeColor},
    -${template.strokeWidth}px ${template.strokeWidth}px 0 ${template.strokeColor},
    ${template.strokeWidth}px ${template.strokeWidth}px 0 ${template.strokeColor}
  ` : 'none';
  return {
    fontFamily: template.fontFamily,
    color: template.color,
    fontStyle: template.style,
    fontWeight,
    textTransform: template.transform,
    backgroundColor: template.bgColor !== 'transparent' ? template.bgColor : undefined,
    padding: template.bgColor !== 'transparent' ? '2px 6px' : undefined,
    textShadow: strokeShadow,
    fontSize: '14px',
  };
};
export const SubtitlePreview = ({ template }: SubtitlePreviewProps) => {
  if (template.id === 'none') {
    return <Ban className="w-6 h-6 text-zinc-500" />;
  }
  return <span style={getTextStyle(template)}>{template.name}</span>;
};
interface SubtitleDisplayProps {
  template: SubtitleTemplate;
  position: 'top' | 'center' | 'bottom';
  fontSize: number;
  text?: string;
}
export const SubtitleDisplay = ({
  template,
  position,
  fontSize,
  text = 'THE QUICK',
}) => {
  const fontWeight = template.weight === 'black' ? 900 : template.weight === 'bold' ? 700 : 400;
  const isGradient = template.color === 'gradient' || template.color === 'split';
  const strokeShadow = template.strokeWidth > 0 ? `
    -${template.strokeWidth}px -${template.strokeWidth}px 0 ${template.strokeColor},
    ${template.strokeWidth}px -${template.strokeWidth}px 0 ${template.strokeColor},
    -${template.strokeWidth}px ${template.strokeWidth}px 0 ${template.strokeColor},
    ${template.strokeWidth}px ${template.strokeWidth}px 0 ${template.strokeColor}
  ` : 'none';
  const positionClass = position === 'top' 
    ? 'top-4' 
    : position === 'center' 
    ? 'top-1/2 -translate-y-1/2' 
    : 'bottom-16';
  const gradientBg = template.color === 'gradient'
    ? 'linear-gradient(90deg, var(--color-brand-accent), var(--color-brand-secondary))'
    : template.color === 'split'
    ? 'linear-gradient(90deg, var(--color-text-primary) 60%, var(--color-brand-primary) 60%)'
    : undefined;
  return (
    <div className={`absolute left-0 right-0 flex justify-center px-4 ${positionClass}`}>
      <span
        style={{
          fontFamily: template.fontFamily,
          color: isGradient ? undefined : template.color,
          fontStyle: template.style,
          fontWeight,
          textTransform: template.transform,
          fontSize: `${fontSize * 0.6}px`,
          textShadow: strokeShadow,
          background: gradientBg,
          WebkitBackgroundClip: isGradient ? 'text' : undefined,
          WebkitTextFillColor: isGradient ? 'transparent' : undefined,
        }}
      >
        {text}
      </span>
    </div>
  );
};







