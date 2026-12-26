/** The saved document. The editor, a future API and the local runner all share this format. */

export const PROJECT_SCHEMA_VERSION = 1;
export type Aspect = '16:9' | '9:16' | '1:1';
export const FRAME_SIZE: Record<Aspect, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 }, '9:16': { width: 720, height: 1280 }, '1:1': { width: 960, height: 960 },
};

export interface VoiceChoice { providerId: string; voiceId: string; name: string; speed: number; volume: number }
export type Background = { kind: 'color'; color: string } | { kind: 'image'; assetId: string };
/** full = photo fills the frame, circle = round cut-out, closeup = zoomed on the face. */
export interface AvatarLayout { mode: 'full' | 'circle' | 'closeup'; radius: number; x: number; y: number; scale: number }

interface ElementBase {
  id: string; name: string;
  /** Position and size as fractions of the frame, 0 to 1. x and y are the top-left corner. */
  x: number; y: number; w: number; h: number;
  /** When it shows, as fractions of the scene, 0 to 1. */
  from: number; to: number;
  hidden?: boolean;
}
export interface TextElement extends ElementBase { type: 'text'; text: string; color: string; size: number; weight: 400 | 600 | 800; align: 'left' | 'center' | 'right'; background?: string }
export interface ShapeElement extends ElementBase { type: 'shape'; shape: 'rect' | 'circle' | 'line'; color: string }
export interface ImageElement extends ElementBase { type: 'image'; assetId: string }
/** Array order is paint order: the last element is on top. */
export type SceneElement = TextElement | ShapeElement | ImageElement;

export interface Word { text: string; start: number; end: number }
/** Scene-relative seconds, stored separately from the generated take. */
export interface CaptionTiming {
  durationSec: number;
  ranges: Array<{ start: number; end: number }>;
}
export interface TakeSegment { audioAssetId: string; /** null = show the still photo */ videoAssetId: string | null; durationSec: number }
/** A finished generation. Stale when inputHash no longer matches the scene. */
export interface SceneTake { inputHash: string; segments: TakeSegment[]; words: Word[]; durationSec: number; createdAt: number; talkingPhotoProviderId: string | null }

export interface Scene {
  id: string; script: string; avatarId: string | null; voice: VoiceChoice | null;
  /** When set, this recording is used and the script is only for captions. */
  audioAssetId: string | null;
  captionTiming?: CaptionTiming | null;
  /** Permission to use the recording when audioAssetId is set. */
  audioConsent?: Consent | null;
  motionPrompt: string; background: Background; layout: AvatarLayout; elements: SceneElement[]; take: SceneTake | null;
}

export interface CaptionSettings { enabled: boolean; styleId: string; y: number }
export interface MusicTrack { assetId: string; name: string; volume: number }
export interface Project {
  schemaVersion: typeof PROJECT_SCHEMA_VERSION;
  id: string; title: string; aspect: Aspect; scenes: Scene[]; captions: CaptionSettings; music: MusicTrack | null;
  /** Visible "AI-generated" disclosure drawn on frames. On by default when omitted or true. */
  aiLabel?: boolean;
  brandKitId: string | null; createdAt: number; updatedAt: number;
}

export type AssetKind = 'image' | 'audio' | 'video';
export interface Asset { id: string; kind: AssetKind; name: string; blob: Blob; durationSec?: number; width?: number; height?: number; createdAt: number }
/** Nobody can be animated without one of these. */
export interface Consent { basis: 'self' | 'permission' | 'synthetic'; attestedAt: number; note?: string }
export interface Avatar { id: string; name: string; photoAssetId: string; consent: Consent; createdAt: number }
export interface BrandKit { id: string; name: string; colors: string[]; logoAssetId: string | null; createdAt: number }
export interface ExportedVideo { id: string; projectId: string; title: string; assetId: string; mimeType: string; durationSec: number; createdAt: number }
