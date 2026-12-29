/** ONNX Model Zoo, revision and Git LFS object hashes checked at source.
 * Super Resolution (Apache-2.0), Fast Neural Style (BSD-3-Clause). See vision.LICENSE.txt. */
const root = 'https://media.githubusercontent.com/media/onnx/models/c5cae0f1942c8d7727372c7b1f6b485aa39e4421/validated/vision/';
const style = (name:string,sha256:string)=>({
  url:root+'style_transfer/fast_neural_style/model/'+name+'-9.onnx',sha256,size:6728029,
});
export const visionModels = {
  Detail:{
    url:root+'super_resolution/sub_pixel_cnn_2016/model/super-resolution-10.onnx',
    size:240078,sha256:'85f36ff88cc504a24af5e0602148bc56a8aa09a58eca8c0da2756f3e8186035e',
  },
  Mosaic:style('mosaic','fa646dedade881243f8d5a2ceb7de2b93675b21fc24f7482894ac4851a9a0a47'),
  Candy:style('candy','9d11a3529d1e547da6ae07201d93484dbab2ec0a3614535752c8f40f0fe2968a'),
  Udnie:style('udnie','8656b6ce7dec8f22ee13c2d557d6b67bd6f550dde88d0f2e7c9972aeb765cc0d'),
};
export type VisionModel = keyof typeof visionModels;
export type Infer = (input:Float32Array,dims:number[])=>Promise<Float32Array>;
export type Request = {model:VisionModel} | {input:Float32Array; dims:number[]};
export type Reply = {progress:number} | {ready:true} | {result:Float32Array} | {error:string};

