import { PETAL } from './lotus';
import { NOISE } from '../core/qihand';

/** Phần đỉnh dùng chung cho Pháp Tướng, toà sen, băng liên và Hoả Phượng: có xương thì theo xương, có `SEN` thì khép mở cánh, vẽ nhiều bản thì đặt từng bản. */
export const VERT = /* glsl */ `#include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN, vW, vE, vL; varying vec2 vU; varying float vTip;
  #ifdef SEN
    uniform float uOpen; ${PETAL}
  #endif
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vL = position; vU = vec2(0.0); vTip = 0.0;
    #ifdef USE_UV_MAP
      vU = uv;
    #endif
    #ifdef SEN
      petal(transformed, objectNormal, uOpen); vTip = aB.z; vU = vec2(aB.w, aL.w); vL = transformed;
    #endif
    #ifdef USE_INSTANCING
      transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz; objectNormal = mat3(instanceMatrix) * objectNormal;
    #endif
    vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * objectNormal; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  }`;
export const FRAG = /* glsl */ `varying vec3 vN, vW, vE, vL; varying vec2 vU; varying float vTip; ${NOISE}
  /** Lấm tấm theo điểm ảnh, để thứ gì sát ống kính thì tan ra chứ không che màn hình. */
  float dots(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`;
