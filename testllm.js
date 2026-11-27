import 'dotenv/config';
import axios from 'axios';

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

if (!OPENROUTER_API_KEY) {
  console.error("❌ Error: OPENROUTER_API_KEY is not set in your .env file.");
  process.exit(1);
}

const MODEL = 'meta-llama/llama-3.3-70b-instruct:free';

async function testLLM() {
  console.log(`🚀 Testing connection to OpenRouter using model: ${MODEL}...`);
  console.log('------------------------------------------------------\n');
  
  try {
    const startTime = Date.now();
    
    const response = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: MODEL,
        messages: [
          { role: 'system', content: 'You are a helpful assistant. NO CONVERSATIONAL TEXT. Keep your response short by outputting ONLY the raw answer' },
          { role: 'user', content: 'hi who are you.' }
        ],
        temperature: 0.7,
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://pitchforge.ai', // Optional but recommended by OpenRouter
          'X-Title': 'SlideCraft AI Tester' // Optional
        }
      }
    );

    const endTime = Date.now();
    const result = response.data;

    console.log('✅ Success! Received response:\n');
    console.log(`"${result.choices[0].message.content}"\n`);
    
    console.log('📊 Usage Statistics:');
    console.log(`- Time taken: ${(endTime - startTime) / 1000}s`);
    console.log(`- Prompt tokens: ${result.usage?.prompt_tokens}`);
    console.log(`- Completion tokens: ${result.usage?.completion_tokens}`);
    console.log(`- Total tokens: ${result.usage?.total_tokens}`);

  } catch (error) {
    console.error('❌ Failed to communicate with OpenRouter API.');
    if (error.response) {
      console.error(`Status Code: ${error.response.status}`);
      console.error('Error Details:', JSON.stringify(error.response.data, null, 2));
    } else {
      console.error('Error Message:', error.message);
    }
  }
}

testLLM();
