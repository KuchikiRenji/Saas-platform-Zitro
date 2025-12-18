import { API_KEYS, API_URLS } from '@/constants/apiKeys';

export interface AddVoiceResponse {
  voice_id: string;
}

export const voiceCloneService = {
  async addVoice(name: string, files: File[], description?: string): Promise<AddVoiceResponse> {
    if (!API_KEYS.ELEVENLABS) {
      throw new Error('ElevenLabs API key is missing');
    }

    const formData = new FormData();
    formData.append('name', name);
    if (description) formData.append('description', description);
    
    // ElevenLabs requires specific file handling. Assuming 'files' are Blob/File objects.
    files.forEach((file) => {
      formData.append('files', file);
    });

    try {
      const response = await fetch(`${API_URLS.ELEVENLABS}/voices/add`, {
        method: 'POST',
        headers: {
          'xi-api-key': API_KEYS.ELEVENLABS,
          // Do NOT set Content-Type header when using FormData, browser sets it with boundary
        },
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail?.message || `Voice cloning failed: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Voice cloning error:', error);
      throw error;
    }
  },
};
