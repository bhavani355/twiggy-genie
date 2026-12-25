import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error("Gemini API key missing");
  process.exit(1);
}

console.log("GEMINI API KEY LOADED");

const ai = new GoogleGenAI({
  apiKey
});

try {
  console.log("Connecting to Gemini AI...");

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-lite",

    contents:
      "You are Twiggy Genie, an intelligent AI food " +
      "ordering assistant. Introduce yourself in two " +
      "short sentences and explain how you can help " +
      "users find food based on their preferences."
  });

  if (!response.text?.trim()) {
    throw new Error("Empty AI response");
  }

  console.log("\nAI RESPONSE:");
  console.log(response.text);

  console.log("\nGEMINI AI CONNECTION PASSED");

} catch (error) {
  console.error("GEMINI CONNECTION FAILED");
  console.error("Status:", error.status ?? "Unknown");
  console.error("Error type:", error.name);
  process.exitCode = 1;
}
