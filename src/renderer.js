// Adapted from Arlan Marat's MIT-licensed renderer.ts.
import { CRT_FRAG, CRT_VERT, TEXT_FRAG, TEXT_VERT } from "./crt-pass.js";

export function createRenderer(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false });
  if (!gl) return null;
  gl.disable(gl.DEPTH_TEST);

  const scratch = document.createElement("canvas");
  if (!scratch.getContext("2d")) return null;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  };

  const link = (vertexSource, fragmentSource) => {
    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vertex || !fragment) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      return null;
    }
    return program;
  };

  const crtProgram = link(CRT_VERT, CRT_FRAG);
  const textProgram = link(TEXT_VERT, TEXT_FRAG);
  if (!crtProgram || !textProgram) return null;

  const C = {
    aPos: gl.getAttribLocation(crtProgram, "aPos"),
    aUv: gl.getAttribLocation(crtProgram, "aUv"),
    uTex: gl.getUniformLocation(crtProgram, "uTex"),
    uTime: gl.getUniformLocation(crtProgram, "uTime"),
    uRes: gl.getUniformLocation(crtProgram, "uRes"),
    uScanline: gl.getUniformLocation(crtProgram, "uScanline"),
    uAberration: gl.getUniformLocation(crtProgram, "uAberration"),
    uCurvature: gl.getUniformLocation(crtProgram, "uCurvature"),
    uBg: gl.getUniformLocation(crtProgram, "uBg"),
  };

  const T = {
    aCorner: gl.getAttribLocation(textProgram, "aCorner"),
    aBounds: gl.getAttribLocation(textProgram, "aBounds"),
    aGlyphUv: gl.getAttribLocation(textProgram, "aGlyphUv"),
    aColor: gl.getAttribLocation(textProgram, "aColor"),
    uTarget: gl.getUniformLocation(textProgram, "uTarget"),
    uAtlas: gl.getUniformLocation(textProgram, "uAtlas"),
  };

  const makeBuffer = (data) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };

  const posBuffer = makeBuffer(new Float32Array([-1, 1, 1, 1, -1, -1, 1, -1]));
  const uvBuffer = makeBuffer(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]));
  const cornerBuffer = makeBuffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  const boundsBuffer = gl.createBuffer();
  const glyphUvBuffer = gl.createBuffer();
  const colorBuffer = gl.createBuffer();
  const glyphTex = gl.createTexture();
  const textTex = gl.createTexture();
  const fbo = gl.createFramebuffer();

  for (const texture of [glyphTex, textTex]) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  const allocate = (buffer, data) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  };

  const stream = (buffer, data, location) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribDivisor(location, 1);
  };

  return {
    gl,
    glyphTex,
    scratch,
    resizeTargets(width, height) {
      canvas.width = width;
      canvas.height = height;
      gl.bindTexture(gl.TEXTURE_2D, textTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    allocateCells(buffers) {
      allocate(boundsBuffer, buffers.bounds);
      allocate(glyphUvBuffer, buffers.glyphUvs);
      allocate(colorBuffer, buffers.colors);
    },
    drawField(count, buffers, background) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(...background, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(textProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glyphTex);
      gl.uniform1i(T.uAtlas, 0);
      gl.uniform2f(T.uTarget, canvas.width, canvas.height);
      gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
      gl.vertexAttribPointer(T.aCorner, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(T.aCorner);
      gl.vertexAttribDivisor(T.aCorner, 0);
      stream(boundsBuffer, buffers.bounds.subarray(0, count * 4), T.aBounds);
      stream(glyphUvBuffer, buffers.glyphUvs.subarray(0, count * 4), T.aGlyphUv);
      stream(colorBuffer, buffers.colors.subarray(0, count * 4), T.aColor);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.vertexAttribDivisor(T.aBounds, 0);
      gl.vertexAttribDivisor(T.aGlyphUv, 0);
      gl.vertexAttribDivisor(T.aColor, 0);
    },
    drawCrt(time, width, height, uniforms) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.disable(gl.BLEND);
      gl.useProgram(crtProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textTex);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
      gl.vertexAttribPointer(C.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(C.aPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.vertexAttribPointer(C.aUv, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(C.aUv);
      gl.vertexAttribDivisor(C.aPos, 0);
      gl.vertexAttribDivisor(C.aUv, 0);
      gl.uniform1i(C.uTex, 0);
      gl.uniform1f(C.uTime, time);
      gl.uniform2f(C.uRes, width, height);
      gl.uniform1f(C.uScanline, uniforms.scanline);
      gl.uniform1f(C.uAberration, uniforms.aberration);
      gl.uniform1f(C.uCurvature, uniforms.curvature);
      gl.uniform3f(C.uBg, ...uniforms.background);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
