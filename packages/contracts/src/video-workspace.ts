import type {
  VideoProject,
  VideoExportSummary,
  VideoMediaResponse,
} from "./video.js";
import type { VideoJobResponse } from "./video-jobs.js";
export type VideoWorkspace = {
  project: VideoProject;
  exports: VideoExportSummary[];
  narration: VideoMediaResponse | null;
  exportMedia: VideoMediaResponse[];
  jobs: VideoJobResponse[];
  processingEnabled: boolean;
};
export type VideoLibraryPage = {
  items: VideoWorkspace[];
  nextCursor: string | null;
};
