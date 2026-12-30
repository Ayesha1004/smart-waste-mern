import * as tf from "@tensorflow/tfjs";
import Jimp from "jimp";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Adjust this path if you place ai-models/ somewhere other than server/ai-models/
const MODEL_ROOT = path.join(
  __dirname, "..", "ai-models"
);

const CLASSES = [
  "cardboard", "glass", "metal",
  "paper", "plastic", "trash"
];

const CONFIDENCE_THRESHOLD = 0.4;

let modelInstance = null;

function getModelConfig() {
  const folder =
    process.env.AI_MODEL_DIR || "waste-classifier";

  if (
    folder !== "waste-classifier" &&
    folder !== "waste-classifier-multilabel"
  ) {
    throw new Error("Invalid AI_MODEL_DIR");
  }

  const modelDir = path.join(MODEL_ROOT, folder);

  const isMultiLabel =
    folder === "waste-classifier-multilabel";

  const config = isMultiLabel
    ? JSON.parse(
        fs.readFileSync(
          path.join(modelDir, "thresholds.json"),
          "utf8"
        )
      )
    : { classes: CLASSES, thresholds: null };

  return { modelDir, isMultiLabel, ...config };
}

/**
 * Plain @tensorflow/tfjs has no built-in local-disk model loader (that
 * normally comes from tfjs-node, whose native binary is broken on Windows).
 * This custom IOHandler reads model.json + weight shards directly via fs.
 */
function createNodeIOHandler(modelDir) {
  return {
    async load() {
      const modelJSON = JSON.parse(
        fs.readFileSync(path.join(modelDir, "model.json"), "utf8")
      );

      let weightSpecs = [];
      const buffers = [];
      for (const group of modelJSON.weightsManifest) {
        weightSpecs = weightSpecs.concat(group.weights);
        for (const shardPath of group.paths) {
          buffers.push(fs.readFileSync(path.join(modelDir, shardPath)));
        }
      }

      const concatenated = Buffer.concat(buffers);
      const weightData = concatenated.buffer.slice(
        concatenated.byteOffset,
        concatenated.byteOffset + concatenated.byteLength
      );

      return {
        modelTopology: modelJSON.modelTopology,
        weightSpecs,
        weightData,
        format: modelJSON.format,
        generatedBy: modelJSON.generatedBy,
        convertedBy: modelJSON.convertedBy,
      };
    },
  };
}

async function getModel(modelDir) {
  if (!modelInstance) {
    console.log("Loading waste classifier:", modelDir);

    modelInstance = tf.loadLayersModel(
      createNodeIOHandler(modelDir)
    ).catch((error) => {
      modelInstance = null;
      throw error;
    });
  }

  return await modelInstance;
}

async function bufferToTensor(imageBuffer) {
  const image = await Jimp.read(imageBuffer);
  image.resize(224, 224);

  const { data } = image.bitmap; // RGBA
  const floatData = new Float32Array(224 * 224 * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    floatData[j] = data[i] / 255;
    floatData[j + 1] = data[i + 1] / 255;
    floatData[j + 2] = data[i + 2] / 255;
  }

  return tf.tensor4d(floatData, [1, 224, 224, 3]);
}

/**
 * Classifies an image buffer. Returns:
 * { wasteType, confidence, needsReview, allPredictions }
 * needsReview is true when confidence falls below CONFIDENCE_THRESHOLD —
 * the controller saves the report either way, just flags it for admin
 * follow-up rather than trusting a low-confidence guess blindly.
 */
export async function classifyWaste(imageBuffer) {
  const config = getModelConfig();

  const model = await getModel(config.modelDir);
  const inputTensor = await bufferToTensor(imageBuffer);

  let predictionTensor;

  try {
    predictionTensor = model.predict(inputTensor);

    const probabilities = Array.from(
      await predictionTensor.data()
    );

    if (probabilities.length !== config.classes.length) {
      throw new Error("Model output and class count mismatch");
    }

    const allPredictions = config.classes
      .map((label, i) => ({
        wasteType: label,
        confidence: probabilities[i],
      }))
      .sort((a, b) => b.confidence - a.confidence);

    // Multi-label model
    if (config.isMultiLabel) {

      const wasteTypes = allPredictions
        .filter(item =>
          item.confidence >=
          config.thresholds[item.wasteType]
        )
        .map(item => ({
          label: item.wasteType,
          confidence: item.confidence,
        }));

      const top = wasteTypes[0] || {
        label: allPredictions[0].wasteType,
        confidence: allPredictions[0].confidence,
      };

      return {
        wasteTypes,
        wasteType: top.label,
        confidence: top.confidence,
        aiConfidence: top.confidence,
        needsReview: wasteTypes.length === 0,
        allPredictions,
      };
    }

    // Original single-label model
    const top = allPredictions[0];

    return {
      wasteTypes: [{
        label: top.wasteType,
        confidence: top.confidence,
      }],
      wasteType: top.wasteType,
      confidence: top.confidence,
      aiConfidence: top.confidence,
      needsReview:
        top.confidence < CONFIDENCE_THRESHOLD,
      allPredictions,
    };

  } finally {
    predictionTensor?.dispose();
    inputTensor.dispose();
  }
}
