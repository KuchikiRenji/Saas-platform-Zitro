import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';

type JobType = 
  | 'transcription'
  | 'voice_clone'
  | 'text_to_speech'
  | 'script_generation'
  | 'image_generation'
  | 'video_export'
  | 'media_processing'
  | 'background_removal'
  | 'vocal_separation';

type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'canceled';

interface ProcessingJob {
  id: string;
  user_id: string;
  type: JobType;
  status: JobStatus;
  progress: number;
  input_data: Record<string, unknown>;
  output_data: Record<string, unknown> | null;
  error: string | null;
  credits_charged: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

interface JobsState {
  jobs: ProcessingJob[];
  activeJobs: ProcessingJob[];
  loading: boolean;
  error: Error | null;
}

export function useJobs() {
  const { user } = useAuth();
  const [state, setState] = useState<JobsState>({
    jobs: [],
    activeJobs: [],
    loading: false,
    error: null,
  });

  const getJob = useCallback(async (_jobId: string): Promise<ProcessingJob | null> => {
    return null;
  }, []);

  const cancelJob = useCallback(async (_jobId: string): Promise<boolean> => {
    return false;
  }, []);

  const subscribeToJob = useCallback((
    _jobId: string,
    _onUpdate: (job: ProcessingJob) => void
  ) => {
    return () => {}; // No-op unsubscribe
  }, []);

  const getJobsByType = useCallback((_type: JobType): ProcessingJob[] => {
    return [];
  }, []);

  const hasActiveJobOfType = useCallback((_type: JobType): boolean => {
    return false;
  }, []);

  return {
    ...state,
    getJob,
    cancelJob,
    subscribeToJob,
    getJobsByType,
    hasActiveJobOfType,
    refresh: () => Promise.resolve(),
  };
}
