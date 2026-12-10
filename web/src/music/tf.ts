// The parts of TensorFlow.js (Apache-2.0) that Basic Pitch uses: the ops, the graph model
// loader and the WebGL and CPU backends. Vite resolves "@tensorflow/tfjs" here
// (vite.config.ts), which leaves out tfjs-layers and tfjs-data.
export * from "@tensorflow/tfjs-core";
export * from "@tensorflow/tfjs-converter";
// Basic Pitch calls ops as tensor methods (tensor.slice()): register them.
import "@tensorflow/tfjs-core/dist/public/chained_ops/register_all_chained_ops";
import "@tensorflow/tfjs-backend-webgl";
import "@tensorflow/tfjs-backend-cpu";
