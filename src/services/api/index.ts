import { getEdgeFunctionUrl } from '../../lib/supabase';

const ENDPOINT_KEYS = ['transcribe', 'generateScript', 'textToSpeech', 'exportVideo'] as const;
type EndpointsMap = { [K in typeof ENDPOINT_KEYS[number]]: string };
let _cachedEndpoints: EndpointsMap | null = null;
function getEndpoints(): EndpointsMap {
  if (!_cachedEndpoints) {
    _cachedEndpoints = {
      transcribe: getEdgeFunctionUrl('transcribe'),
      generateScript: getEdgeFunctionUrl('generate-script'),
      textToSpeech: getEdgeFunctionUrl('text-to-speech'),
      exportVideo: getEdgeFunctionUrl('export-video'),
    };
  }
  return _cachedEndpoints;
}
export const API_ENDPOINTS: EndpointsMap = new Proxy({} as EndpointsMap, {
  get(_, prop: string) {
    return getEndpoints()[prop as keyof EndpointsMap];
  },
});

export { transcriptionService } from './transcriptionService';
export { scriptService } from './scriptService';
export { ttsService } from './ttsService';
export { projectService } from './projectService';
export { exportService } from './exportService';
export { voiceCloneService, textToSpeechService, voiceProcessingService } from './voiceService';
export { runwayService } from './runwayService';
export { lemonSqueezyService } from './lemonSqueezyService';
