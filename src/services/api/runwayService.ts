import { invokeEdgeFunction } from '@/lib/supabase';

export type RunwayModel = 'gen3a_turbo' | 'gen4.5' | 'veo3' | 'veo3.1' | 'veo3.1_fast';

interface RunwayGenerateRequest {
  prompt: string;
  model?: RunwayModel;
  seconds?: number;
  aspect_ratio?: '16:9' | '9:16' | '1:1';
  style?: 'cinematic' | 'anime' | 'photographic';
}

interface RunwayTaskResponse {
  id: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  output?: string[];
  failure?: string;
  progress?: number;
}

const POLLING_INTERVAL = 2000;
const MAX_ATTEMPTS = 60; 

export const runwayService = {
  async generateVideo(request: RunwayGenerateRequest): Promise<string> {
    const ratioMap = {
      '16:9': '1280:720',
      '9:16': '720:1280',
      '1:1': '1024:1024'
    };
    const resolution = ratioMap[request.aspect_ratio || '9:16'] || '720:1280';

    let finalPrompt = request.prompt;
    if (request.style) {
      finalPrompt += `, ${request.style} style`;
    }

    const modelToUse = request.model || 'gen3a_turbo';

    const taskData = await invokeEdgeFunction<{ id?: string }>('runway-proxy', {
      path: '/text_to_video',
      method: 'POST',
      body: {
        promptText: finalPrompt,
        model: modelToUse,
        duration: request.seconds || 5,
        ratio: resolution,
      }
    });

    const taskId = taskData.id;

    if (!taskId) throw new Error('No task ID returned from Runway');

    let attempts = 0;
    while (attempts < MAX_ATTEMPTS) {
      await new Promise(resolve => setTimeout(resolve, POLLING_INTERVAL));
      
      const statusData = await invokeEdgeFunction<RunwayTaskResponse>('runway-proxy', {
        path: `/tasks/${taskId}`,
        method: 'GET'
      });

      if (statusData.status === 'SUCCEEDED' && statusData.output?.[0]) {
        return statusData.output[0];
      }

      if (statusData.status === 'FAILED') {
        throw new Error(statusData.failure || 'Runway video generation failed');
      }

      attempts++;
    }

    throw new Error('Runway generation timed out');
  }
};
