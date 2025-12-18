import { invokeEdgeFunction } from '@/lib/supabase';

export interface GenerateImageRequest {
  prompt: string;
  n?: number;
  size?: '1024x1024' | '1024x1792' | '1792x1024';
  quality?: 'standard' | 'hd';
  style?: 'vivid' | 'natural';
}

export interface GeneratedImageResponse {
  created: number;
  data: {
    url: string;
    revised_prompt?: string;
  }[];
}

export const imageService = {
  async generateImage(request: GenerateImageRequest): Promise<GeneratedImageResponse> {
    return invokeEdgeFunction<GeneratedImageResponse>('openai-proxy', {
      path: '/images/generations',
      method: 'POST',
      body: {
        model: 'dall-e-3',
        prompt: request.prompt,
        n: 1,
        size: request.size || '1024x1024',
        quality: request.quality || 'standard',
        style: request.style || 'vivid',
        response_format: 'url',
      }
    });
  },
};
