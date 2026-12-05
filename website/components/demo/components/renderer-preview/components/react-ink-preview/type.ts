import type { PreviewBuild, PreviewStreaming } from '../../type';

export interface ReactInkPreviewProps {
  text: string;

  streaming?: PreviewStreaming;

  build?: PreviewBuild;

  dark: boolean;
}
