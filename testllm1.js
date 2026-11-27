import "dotenv/config";

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

if (!OPENROUTER_API_KEY) {
  throw new Error("OPENROUTER_API_KEY is missing. Check your .env file.");
}

async function checkOpenRouterKey() {
  const response = await fetch("https://openrouter.ai/api/v1/key", {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
  });

  const text = await response.text();

  console.log("Status:", response.status);
  console.log("Response:", text);
}

checkOpenRouterKey();