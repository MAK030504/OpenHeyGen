// The same Zod schemas serve both validation and the CLI's machine-readable API reference.
import {z} from 'zod';

export const scopes = ['projects:read', 'projects:write', 'assets:read', 'assets:write', 'jobs:read', 'jobs:run', 'models:read', 'models:run'];
const text = z.string().trim().min(1).max(4000);
const id = z.uuid();
const name = z.string().trim().min(1).max(120);
const time = z.number().nonnegative().max(7200);
const shape = z.enum(['16:9','9:16','1:1']);
const model = z.string().regex(/^[a-zA-Z0-9_.-]{1,100}$/);
const version = z.number().int().positive();
export const revision = z.coerce.number().int().positive();
export const stages = {
  agent:'script',voices:'voice',speech:'voice',translate:'translate',dub:'voice',image:'image','talking-photo':'talking-photo',
};
const voice = {model,voiceId:z.string().min(1).max(200),speed:z.number().min(.5).max(2)};
const cue = z.strictObject({start:time,end:time,text}).refine(c=>c.start<c.end);
const object = z.strictObject;
export const operation = z.discriminatedUnion('kind',[
  object({kind:z.literal('agent'), model, instruction:text, previous:id.optional(), targetSeconds:z.number().int().min(5).max(900).optional()}),
  object({kind:z.literal('composition'),title:name.max(80),aspect:shape,html:z.string().min(1).max(16000),script:text.optional()}),
  object({kind:z.literal('voices'),model}),
  object({kind:z.literal('speech'),...voice,text,language:name.optional()}),
  object({kind:z.literal('translate'),model,texts:z.array(text).min(1).max(100),sourceLanguage:name.optional(),targetLanguage:name}),
  object({kind:z.literal('dub'),...voice,assetId:id,captions:z.boolean(),cues:z.array(cue).min(1).max(100)
    .refine(cues=>cues.every((row,i)=>!i || cues[i-1].end<=row.start))}),
  object({kind:z.literal('clip'),assetId:id,start:time,end:time,aspect:shape}),
  object({kind:z.literal('image'),model,prompt:text.max(2000),aspect:shape}),
  object({kind:z.literal('talking-photo'),model,photoId:id,audioId:id,resolution:z.enum(['480p','720p']),motionPrompt:text.max(500).optional()}),
]);
const scene = z.object({id:z.string().min(1).max(200),script:z.string().max(200000),elements:z.array(z.unknown()).max(1000)}).passthrough();
const scenes = z.array(scene).min(1).max(1000).refine(items=>new Set(items.map(x=>x.id)).size===items.length);
export const inputs = {
  'POST /v1/keys': object({name, scopes:z.array(z.enum(scopes)).min(1).max(scopes.length),days:z.number().int().min(1).max(90).default(7)}),
  'POST /v1/projects':object({
    expiresAt:z.number().int().positive().optional(),
    render:z.object({format:z.literal('openheygen-render-1'),plan:z.object({format:z.enum(['mp4','webm'])}).passthrough(),
      permissions:z.array(z.unknown()),fonts:z.array(z.unknown()),pronunciation:z.array(z.string())}).passthrough().optional(),
    backup:z.object({format:z.literal('talking-video-project'),version:z.literal(1),project:z.object({title:z.string().min(1).max(1000),aspect:shape,scenes}).passthrough(),
      assets:z.array(z.unknown()),avatars:z.array(z.unknown())}).passthrough(),
  }),
  'PATCH /v1/projects/:id/scenes/:scene':object({revision:version,script:z.string().max(200000).optional(),
    color:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),imageAssetId:id.optional()})
    .refine(v=>!(v.color && v.imageAssetId) && (v.script!==undefined || v.color || v.imageAssetId)),
  'POST /v1/projects/:id/render':object({revision:version,format:z.enum(['mp4','webm'])}),
  'PUT /v1/assets/:id/consent':object({basis:z.enum(['self','permission','synthetic'])}),
  'POST /v1/operations':operation,
  'POST /v1/bulk':object({operations:z.array(operation).min(1).max(20)}),
};
export const catalog = z.array(object({id:model,name,stage:z.enum(['script','voice','translate','image','talking-photo']),
  location:z.enum(['browser','local','remote']),selected:z.boolean(),
  maxChars:z.number().int().positive().optional(),
  speed:object({min:z.number(),max:z.number()}).optional(),
  resolutions:z.array(z.enum(['480p','720p'])).optional(),
})).max(100);
export const results = {
  agent:object({scenes:z.array(z.string().trim().min(1).max(200000)).min(1).max(1000),projectId:id.optional()}),
  voices:object({voices:z.array(object({id:z.string(),name:z.string(),language:z.string().optional(),gender:z.string().optional()}))}),
  translate:object({texts:z.array(z.string().trim().min(1)).min(1).max(100)}),
  composition:inputs['POST /v1/projects'].shape.backup,
};
export const page = z.strictObject({
  limit:z.coerce.number().int().min(1).max(100).default(20),
  offset:z.coerce.number().int().nonnegative().max(1000000).default(0),
});
export const activity = object({fraction:z.number().min(0).max(1).optional(),failed:z.boolean().optional()});
export const apiSchema = () => ({
  authentication:'Authorization: Bearer <token>. Keep tokens out of URLs. Use Idempotency-Key (8 to 100 letters, digits, dot, underscore or hyphen) for job submissions.',
  scopes, pagination:'?limit=20&offset=0. Page size 1 to 100.',
  input:Object.fromEntries(Object.entries(inputs).map(([key,value])=>[key,z.toJSONSchema(value,{io:'input'})])),
  results:Object.fromEntries(Object.entries(results).map(([key,value])=>[key,z.toJSONSchema(value)])),
  stages,
  permissions:{
    'projects:read':'List copies and read their scenes. Also grant assets:read to download a copy with its media.',
    'projects:write':'Edit a scene or delete a project using its current revision.',
    'assets:read':'List, download or reference files. The owner must approve any media used in a request.',
    'assets:write':'Upload or remove files.',
    'jobs:read':'Read results, job status and agent turns submitted by this key.',
    'jobs:run':'Render a prepared revision. Also grant jobs:read to get results and cancel renders.',
    'models:read':'List the sources shared by Studio.',
    'models:run':'With jobs:read, submit operations for approval and cancel your requests.',
  },
  output:'Jobs return id, kind, status, progress (0 to 1) and optional error. Poll GET /v1/jobs/:id. DELETE to cancel. Download GET /v1/jobs/:id/result. GET /v1/agents/:id returns the session through that revision.',
  media:'POST /v1/assets with raw file bytes and exact content type. GET /v1/assets/:id/file to download. Only the owner can grant or withdraw consent with PUT or DELETE /v1/assets/:id/consent. Use DELETE /v1/assets/:id to remove. Files and project snapshots are limited to 100 MB.',
  projects:'GET /v1/projects lists copies. GET /v1/projects/:id for scene IDs, /file for a backup. DELETE /v1/projects/:id?revision=N removes the copy. Script changes require fresh takes and another prepared copy.',
  operations:'Use a selected source ID for model. Find voices with a voices request. For talking-photo, approve both the photo and voice recording. Dub cues must be ordered and non-overlapping, within a video up to ten minutes. Clip times are in seconds. Batches contain 1–20 requests. Each one needs separate approval.',
  approval:'An owner runs each model or composition request in Projects → Make videos from code. Use GET /v1/models to find the selected, configured sources. Use the job ID of an agent result as previous for another turn.',
});
