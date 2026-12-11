import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import moduleUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import rookie from './models/rookie.onnx?url';
import hover from './models/hover.onnx?url';
import recovery from './models/recovery.onnx?url';
import type { PolicyKind } from './flight';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = {
  wasm: new URL(wasm, document.baseURI).href,
  mjs: new URL(moduleUrl, document.baseURI).href,
};

const urls = { rookie, hover, recovery };
const sessions = new Map<PolicyKind, Promise<InferenceSession>>();

export async function loadPolicy(kind: PolicyKind) {
  let session = sessions.get(kind);
  if (!session) {
    session = InferenceSession.create(urls[kind], {
      executionProviders: ['wasm'],
    });
    sessions.set(kind, session);
  }
  try {
    return await session;
  } catch (error) {
    sessions.delete(kind);
    throw error;
  }
}

export async function infer(
  session: InferenceSession,
  obs: Float32Array<ArrayBuffer>,
) {
  const input = new Tensor('float32', obs, [1, obs.length]);
  try {
    const result = await session.run({ obs_0: input });
    const output = result.deterministic_continuous_actions;
    try {
      return (output.data as Float32Array).slice();
    } finally {
      output.dispose();
    }
  } finally {
    input.dispose();
  }
}
