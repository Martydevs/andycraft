import type { GraphicsDevice, StandardMaterial } from 'playcanvas';
import { SHADERLANGUAGE_GLSL, SHADERLANGUAGE_WGSL } from 'playcanvas';

/**
 * A `transformVS` override that sways flowers and leaves in a light breeze. The sway weight
 * comes from the vertex colour alpha the mesher wrote (1 at a flower's top, 0 at its root, a
 * small constant for leaf blocks) and the phase from the undisplaced world position, so
 * vertices shared between quads always move together. Everything else in the stock chunk is
 * kept, including the instancing path through `getModelMatrix()`.
 */
const SWAY_GLSL = /* glsl */ `
#ifdef PIXELSNAP
uniform vec4 uScreenSize;
#endif
#ifdef SCREENSPACE
uniform float projectionFlipY;
#endif
uniform float uSwayTime;

vec3 swayOffset(vec3 posW, float weight) {
    float phase = posW.x * 0.9 + posW.z * 0.7 + posW.y * 0.3;
    float t = uSwayTime;
    float gust = 0.6 + 0.4 * sin(t * 0.37 + posW.x * 0.05);
    float x = sin(t * 1.6 + phase) * 0.6 + sin(t * 2.7 + phase * 1.3) * 0.4;
    float z = cos(t * 1.3 + phase * 0.8) * 0.7 + sin(t * 3.1 + phase) * 0.3;
    return vec3(x * 0.07, 0.0, z * 0.05) * weight * gust;
}

vec4 evalWorldPosition(vec3 vertexPosition, mat4 modelMatrix) {
    vec3 localPos = getLocalPosition(vertexPosition);
    #ifdef NINESLICED
        localPos.xz *= outerScale;
        vec2 positiveUnitOffset = clamp(vertexPosition.xz, vec2(0.0), vec2(1.0));
        vec2 negativeUnitOffset = clamp(-vertexPosition.xz, vec2(0.0), vec2(1.0));
        localPos.xz += (-positiveUnitOffset * innerOffset.xy + negativeUnitOffset * innerOffset.zw) * vertex_texCoord0.xy;
        vTiledUv = (localPos.xz - outerScale + innerOffset.xy) * -0.5 + 1.0;
        localPos.xz *= -0.5;
        localPos = localPos.xzy;
    #endif
    vec4 posW = modelMatrix * vec4(localPos, 1.0);
    #ifdef VERTEX_COLOR
        posW.xyz += swayOffset(posW.xyz, vertex_color.a);
    #endif
    #ifdef SCREENSPACE
        posW.zw = vec2(0.0, 1.0);
    #endif
    return posW;
}

vec4 getPosition() {
    dModelMatrix = getModelMatrix();
    vec4 posW = evalWorldPosition(vertex_position.xyz, dModelMatrix);
    dPositionW = posW.xyz;
    vec4 screenPos;
    #ifdef UV1LAYOUT
        screenPos = vec4(vertex_texCoord1.xy * 2.0 - 1.0, 0.5, 1);
        #ifdef WEBGPU
            screenPos.y *= -1.0;
        #endif
    #else
        #ifdef SCREENSPACE
            screenPos = posW;
            screenPos.y *= projectionFlipY;
        #else
            screenPos = matrix_viewProjection * posW;
        #endif
        #ifdef PIXELSNAP
            screenPos.xy = (screenPos.xy * 0.5) + 0.5;
            screenPos.xy *= uScreenSize.xy;
            screenPos.xy = floor(screenPos.xy);
            screenPos.xy *= uScreenSize.zw;
            screenPos.xy = (screenPos.xy * 2.0) - 1.0;
        #endif
    #endif
    return screenPos;
}

vec3 getWorldPosition() {
    return dPositionW;
}
`;

const SWAY_WGSL = /* wgsl */ `
#ifdef PIXELSNAP
    uniform uScreenSize: vec4f;
#endif
#ifdef SCREENSPACE
    uniform projectionFlipY: f32;
#endif
uniform uSwayTime: f32;

fn swayOffset(posW: vec3f, weight: f32) -> vec3f {
    let phase = posW.x * 0.9 + posW.z * 0.7 + posW.y * 0.3;
    let t = uniform.uSwayTime;
    let gust = 0.6 + 0.4 * sin(t * 0.37 + posW.x * 0.05);
    let x = sin(t * 1.6 + phase) * 0.6 + sin(t * 2.7 + phase * 1.3) * 0.4;
    let z = cos(t * 1.3 + phase * 0.8) * 0.7 + sin(t * 3.1 + phase) * 0.3;
    return vec3f(x * 0.07, 0.0, z * 0.05) * weight * gust;
}

fn evalWorldPosition(vertexPosition: vec3f, modelMatrix: mat4x4f) -> vec4f {
    var localPos: vec3f = getLocalPosition(vertexPosition);
    #ifdef NINESLICED
        var localPosXZ: vec2f = localPos.xz;
        localPosXZ = localPosXZ * uniform.outerScale;
        let positiveUnitOffset: vec2f = clamp(vertexPosition.xz, vec2f(0.0), vec2f(1.0));
        let negativeUnitOffset: vec2f = clamp(-vertexPosition.xz, vec2f(0.0), vec2f(1.0));
        localPosXZ = localPosXZ + (-positiveUnitOffset * uniform.innerOffset.xy + negativeUnitOffset * uniform.innerOffset.zw) * vertex_texCoord0.xy;
        dTiledUvGlobal = (localPosXZ - uniform.outerScale + uniform.innerOffset.xy) * -0.5 + 1.0;
        localPosXZ = localPosXZ * -0.5;
        localPos = vec3f(localPosXZ.x, localPosXZ.y, localPos.y);
    #endif
    var posW: vec4f = modelMatrix * vec4f(localPos, 1.0);
    #ifdef VERTEX_COLOR
        posW = vec4f(posW.xyz + swayOffset(posW.xyz, vertex_color.a), posW.w);
    #endif
    #ifdef SCREENSPACE
        posW = vec4f(posW.xy, 0.0, 1.0);
    #endif
    return posW;
}

fn getPosition() -> vec4f {
    dModelMatrix = getModelMatrix();
    let posW: vec4f = evalWorldPosition(vertex_position.xyz, dModelMatrix);
    dPositionW = posW.xyz;
    var screenPos: vec4f;
    #ifdef UV1LAYOUT
        screenPos = vec4f(vertex_texCoord1.xy * 2.0 - 1.0, 0.5, 1.0);
        screenPos.y *= -1.0;
    #else
        #ifdef SCREENSPACE
            screenPos = posW;
            screenPos.y *= uniform.projectionFlipY;
        #else
            screenPos = uniform.matrix_viewProjection * posW;
        #endif
        #ifdef PIXELSNAP
            screenPos.xy = (screenPos.xy * 0.5) + 0.5;
            screenPos.xy *= uniforms.uScreenSize.xy;
            screenPos.xy = floor(screenPos.xy);
            screenPos.xy *= uniforms.uScreenSize.zw;
            screenPos.xy = (screenPos.xy * 2.0) - 1.0;
        #endif
    #endif
    return screenPos;
}

fn getWorldPosition() -> vec3f {
    return dPositionW;
}
`;

/** Maximum world-space displacement, used to pad the mesh bounds. */
export const SWAY_MAX_OFFSET = 0.12;

/**
 * Installs the sway chunk on a material and returns the per-frame clock update.
 *
 * @param device - The graphics device (the time uniform is global).
 * @param material - The alpha-tested block material.
 * @returns The updater to call every frame.
 */
export const applySway = (device: GraphicsDevice, material: StandardMaterial) => {
    material.shaderChunksVersion = '2.22';
    material.getShaderChunks(SHADERLANGUAGE_GLSL).set('transformVS', SWAY_GLSL);
    material.getShaderChunks(SHADERLANGUAGE_WGSL).set('transformVS', SWAY_WGSL);
    material.update();

    const time = device.scope.resolve('uSwayTime');
    let t = 0;
    time.setValue(0);
    return (dt: number) => {
        t += dt;
        time.setValue(t);
    };
};
