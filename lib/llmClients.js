const axios = require('axios');

async function askLLM(prompt, { context = {}, max_tokens = 512 } = {}) {
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (anthropicKey) {
    try {
      const res = await axios.post('https://api.anthropic.com/v1/messages', {
        model: 'claude-3-5-sonnet-20240620',
        messages: [{ role: 'user', content: prompt }],
        max_tokens
      }, { headers: { 'x-api-key': anthropicKey, 'Content-Type': 'application/json' }});
      const text = res.data?.content?.[0]?.text || res.data?.completion || JSON.stringify(res.data);
      return String(text).trim();
    } catch (e) {
      console.warn('Anthropic failed:', e.message);
    }
  }

  if (openaiKey) {
    try {
      const res = await axios.post('https://api.openai.com/v1/chat/completions', {
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens
      }, { headers: { Authorization: `Bearer ${openaiKey}`, 'Content-Type': 'application/json' }});
      return res.data?.choices?.[0]?.message?.content?.trim() || JSON.stringify(res.data);
    } catch (e) {
      console.warn('OpenAI failed:', e.message);
    }
  }

  return `No LLM configured. Provide keys in Settings.`;
}

module.exports = { askLLM };
