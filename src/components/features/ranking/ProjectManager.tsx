import { useState, useEffect } from 'react';
import { Save, Clock, Trash2, FolderOpen } from 'lucide-react';
import { RankingConfig, RankingProject } from './types';

interface ProjectManagerProps {
  currentConfig: RankingConfig;
  onLoadProject: (config: RankingConfig) => void;
}

const PROJECT_STORAGE_KEY = 'ranking_projects';
const AUTO_SAVE_KEY = 'ranking_autosave';
const AUTO_SAVE_INTERVAL = 30000;

export const ProjectManager = ({
  currentConfig,
  onLoadProject,
}: ProjectManagerProps) => {
  const [projects, setProjects] = useState<RankingProject[]>([]);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Array<Omit<RankingProject, 'lastModified'> & { lastModified: string }>;
      setProjects(
        parsed.map((p) => ({
          ...p,
          lastModified: new Date(p.lastModified),
        }))
      );
    }
  }, []);

  useEffect(() => {
    const autoSave = () => {
      localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify({
        config: currentConfig,
        timestamp: new Date().toISOString(),
      }));
      setLastSaved(new Date());
    };

    const interval = setInterval(autoSave, AUTO_SAVE_INTERVAL);
    return () => clearInterval(interval);
  }, [currentConfig]);

  const saveToStorage = (updatedProjects: RankingProject[]) => {
    localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(updatedProjects));
    setProjects(updatedProjects);
  };

  const handleSaveProject = (name?: string) => {
    const projectName = name || `Project ${new Date().toLocaleString()}`;

    const newProject: RankingProject = {
      id: `project_${Date.now()}`,
      name: projectName,
      config: currentConfig,
      lastModified: new Date(),
      version: 1,
    };

    saveToStorage([...projects, newProject]);
  };

  const handleLoadProject = (project: RankingProject) => {
    onLoadProject(project.config);
  };

  const handleDeleteProject = (id: string) => {
    saveToStorage(projects.filter((p) => p.id !== id));
  };

  const handleRestoreAutoSave = () => {
    const autoSave = localStorage.getItem(AUTO_SAVE_KEY);
    if (autoSave) {
      const { config } = JSON.parse(autoSave);
      onLoadProject(config);
    }
  };

  const formatTimeAgo = (date: Date) => {
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="bg-gradient-to-br from-zinc-900 to-zinc-950 border border-emerald-500/20 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-6 bg-gradient-to-r from-emerald-500/10 to-transparent border-b border-emerald-500/15">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl sm:rounded-2xl shadow-lg shadow-emerald-500/40">
              <FolderOpen size={24} className="sm:w-7 sm:h-7 text-white" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-base sm:text-xl font-extrabold text-white">Project Manager</h3>
              <p className="text-xs sm:text-sm text-white/50">
                {projects.length} saved project{projects.length !== 1 ? 's' : ''}
              </p>
              {lastSaved && (
                <p className="text-[10px] sm:text-xs text-emerald-500/70 flex items-center gap-1.5 mt-0.5">
                  <Clock size={10} />
                  Auto-saved {formatTimeAgo(lastSaved)}
                </p>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={handleRestoreAutoSave}
              className="flex-1 sm:flex-none px-3 sm:px-4 py-2.5 sm:py-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-500 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-emerald-500/20 hover:border-emerald-500 active:scale-95 transition-all touch-target"
              type="button"
            >
              <Clock size={16} />
              <span className="hidden xs:inline">Restore</span>
              <span className="xs:hidden">Restore</span>
            </button>
            <button
              onClick={() => handleSaveProject()}
              className="flex-1 sm:flex-none px-3 sm:px-4 py-2.5 sm:py-2.5 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:from-emerald-400 hover:to-emerald-500 active:scale-95 transition-all shadow-lg shadow-emerald-500/30 touch-target"
              type="button"
            >
              <Save size={16} />
              <span>Save</span>
            </button>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6">
        {projects.length === 0 ? (
          <div className="py-12 sm:py-16 text-center text-white/30">
            <p className="text-sm sm:text-base font-semibold text-white/60 mb-2">
              No saved projects
            </p>
            <p className="text-xs sm:text-sm">Projects are automatically saved every 30 seconds</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {projects.map((project) => (
              <button
                key={project.id}
                className="w-full p-3 sm:p-4 bg-white/[0.02] border-2 border-white/[0.08] rounded-xl hover:bg-white/[0.04] hover:border-emerald-500/40 active:scale-[0.99] transition-all text-left flex items-center justify-between gap-3 touch-target"
                onClick={() => handleLoadProject(project)}
                type="button"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm sm:text-base font-bold text-white truncate">{project.name}</p>
                  <p className="text-[10px] sm:text-xs text-white/40 flex items-center gap-2 sm:gap-3 mt-1">
                    <span>{formatTimeAgo(project.lastModified)}</span>
                    <span>•</span>
                    <span>v{project.version}</span>
                    <span>•</span>
                    <span>{project.config.videos.length} videos</span>
                  </p>
                </div>
                <button
                  className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center bg-white/5 border border-white/10 rounded-xl text-white/60 hover:bg-red-500/20 hover:border-red-500 hover:text-red-500 active:scale-95 transition-all touch-target shrink-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteProject(project.id);
                  }}
                  title="Delete"
                  type="button"
                >
                  <Trash2 size={16} />
                </button>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
